using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Speech.Recognition;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using AuraBar.Models;
using Microsoft.Win32;

namespace AuraBar.Services;

/// <summary>High-level actions understood by the PC command parser.</summary>
public enum PcCommandKind
{
    OpenApp,
    SearchFiles,
    WebSearch,
    VolumeUp,
    VolumeDown,
    Mute,
    PlayPause,
    NextTrack,
    PreviousTrack,
    Lock,
    Sleep,
    Unknown
}

/// <summary>
/// A parsed command plus everything the UI needs to animate it: whether a desktop shortcut
/// was found, an approximate screen position for the icon and the label Neo shows.
/// </summary>
public sealed class PcCommandPlan
{
    public PcCommandKind Kind { get; init; }

    public string Label { get; init; } = string.Empty;

    public string Argument { get; init; } = string.Empty;

    public bool FoundOnDesktop { get; init; }

    public string? ShortcutPath { get; init; }

    /// <summary>Approximate screen pixel of the desktop icon (work-area coordinates).</summary>
    public double IconX { get; init; }

    public double IconY { get; init; }
}

/// <summary>Outcome of executing a parsed command.</summary>
public sealed class PcControlResult
{
    public bool Success { get; init; }

    public string Message { get; init; } = string.Empty;
}

/// <summary>
/// Natural-language control of Windows: opens apps (desktop shortcuts first, then the shell,
/// registry and PATH), searches files or the web, drives volume and media, and locks or sleeps
/// the PC. Voice input uses the Windows speech recogniser when a microphone grammar is installed;
/// the same parser also accepts typed commands from Neo's chat bar.
/// </summary>
public sealed class PcControlService : IDisposable
{
    private readonly MediaService _mediaService;

    /// <summary>
    /// Probes the Windows speech stack once, off the startup path. Some Windows installs and
    /// .NET 8 builds have no recogniser pack, so creating the engine must never be attempted
    /// until the user actually asks for voice input.
    /// </summary>
    private static readonly Lazy<bool> SpeechInstalled = new(ProbeSpeech, LazyThreadSafetyMode.ExecutionAndPublication);

    private SpeechRecognitionEngine? _recognizer;
    private bool _speechUnavailable;
    private bool _disposed;

    public PcControlService(MediaService mediaService)
    {
        _mediaService = mediaService;
    }

    /// <summary>Raised on the calling thread when listening starts or stops.</summary>
    public event EventHandler<string>? VoiceStatusChanged;

    /// <summary>Raised for every final speech phrase so the UI can echo it.</summary>
    public event EventHandler<string>? PhraseRecognized;

    public bool IsListening => _recognizer is not null;

    public bool IsSpeechAvailable => !_speechUnavailable && SpeechInstalled.Value;

    private static bool ProbeSpeech()
    {
        try
        {
            return SpeechRecognitionEngine.InstalledRecognizers().Count > 0;
        }
        catch
        {
            // Missing recogniser pack, missing Windows speech assembly, or a broken SAPI
            // registration. Voice input is simply unavailable; the app keeps running.
            return false;
        }
    }

    private void RaiseVoiceStatus(string message)
    {
        try
        {
            VoiceStatusChanged?.Invoke(this, message);
        }
        catch
        {
            // A failing listener must not take the recogniser or the app down.
        }
    }

    /// <summary>Starts continuous dictation on the default microphone.</summary>
    public bool StartListening()
    {
        if (_disposed || _recognizer is not null)
        {
            return _recognizer is not null;
        }

        if (_speechUnavailable || !SpeechInstalled.Value)
        {
            _speechUnavailable = true;
            RaiseVoiceStatus("Voice input is not installed on this PC. Typed PC commands still work.");
            return false;
        }

        SpeechRecognitionEngine? recognizer = null;

        try
        {
            recognizer = new SpeechRecognitionEngine(CultureInfo.CurrentCulture);

            recognizer.SetInputToDefaultAudioDevice();
            recognizer.LoadGrammar(new DictationGrammar());
            recognizer.SpeechRecognized += OnSpeechRecognized;
            recognizer.RecognizeCompleted += OnRecognizeCompleted;
            recognizer.RecognizeAsync(RecognizeMode.Multiple);

            _recognizer = recognizer;
            RaiseVoiceStatus("Listening — say “open Chrome” or “Chrome aç”.");
            return true;
        }
        catch (Exception ex)
        {
            try
            {
                recognizer?.Dispose();
            }
            catch
            {
                // The half-built engine is already unusable.
            }

            DisposeRecognizer();
            _speechUnavailable = true;
            RaiseVoiceStatus("Voice input is unavailable: " + ex.Message);
            return false;
        }
    }

    public void StopListening()
    {
        if (_recognizer is null)
        {
            return;
        }

        try
        {
            _recognizer.RecognizeAsyncCancel();
        }
        catch
        {
            // Already stopped.
        }

        DisposeRecognizer();
        RaiseVoiceStatus("Voice input stopped.");
    }

    public void ToggleListening()
    {
        if (IsListening)
        {
            StopListening();
        }
        else
        {
            StartListening();
        }
    }

    private void OnSpeechRecognized(object? sender, SpeechRecognizedEventArgs e)
    {
        if (e.Result is null || e.Result.Confidence < 0.35f)
        {
            return;
        }

        var text = e.Result.Text?.Trim();

        if (string.IsNullOrWhiteSpace(text))
        {
            return;
        }

        try
        {
            PhraseRecognized?.Invoke(this, text);
        }
        catch
        {
            // Keep the recogniser alive even if a UI listener faults.
        }
    }

    private void OnRecognizeCompleted(object? sender, RecognizeCompletedEventArgs e)
    {
        if (e.Error is not null)
        {
            RaiseVoiceStatus("Voice input stopped: " + e.Error.Message);
            DisposeRecognizer();
        }
    }

    /// <summary>
    /// Parses English and Turkish phrasing into a command plan. Desktop shortcuts are scanned
    /// here so the UI can animate Neo to the real icon position.
    /// </summary>
    public PcCommandPlan Parse(string? text)
    {
        var raw = (text ?? string.Empty).Trim();

        if (raw.Length == 0)
        {
            return new PcCommandPlan { Kind = PcCommandKind.Unknown, Label = "Say or type a command" };
        }

        // Strip a leading wake word and punctuation.
        var normalized = raw.ToLowerInvariant().Trim(' ', '.', '!', '?', ',', ';');

        foreach (var prefix in new[] { "hey aura", "hey neo", "aura", "neo", "please", "lütfen" })
        {
            if (normalized.StartsWith(prefix + " ", StringComparison.Ordinal))
            {
                normalized = normalized[(prefix.Length + 1)..].Trim();
            }
        }

        if (ContainsAny(normalized, "lock", "kilitle"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.Lock, Label = "Locking the PC" };
        }

        if (Matches(normalized, "sleep") || ContainsAny(normalized, "uyku", "uyu"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.Sleep, Label = "Putting the PC to sleep" };
        }

        if (ContainsAny(normalized, "mute", "sessize al", "sesi kapat"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.Mute, Label = "Toggling mute" };
        }

        if (ContainsAny(normalized, "volume up", "turn it up", "sesi aç", "ses aç", "sesi yükselt"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.VolumeUp, Label = "Raising the volume" };
        }

        if (ContainsAny(normalized, "volume down", "turn it down", "sesi kıs", "ses kıs", "sesi azalt"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.VolumeDown, Label = "Lowering the volume" };
        }

        if (ContainsAny(normalized, "next track", "next song", "sonraki şarkı", "sonraki parça", "şarkıyı geç"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.NextTrack, Label = "Next track" };
        }

        if (ContainsAny(normalized, "previous track", "previous song", "önceki şarkı", "önceki parça"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.PreviousTrack, Label = "Previous track" };
        }

        if (ContainsAny(normalized, "pause", "play music", "resume music", "duraklat", "müziği aç", "müziği duraklat", "çal"))
        {
            return new PcCommandPlan { Kind = PcCommandKind.PlayPause, Label = "Play or pause" };
        }

        var searchFiles = StripPrefix(normalized, "search files for", "find file", "find files", "find", "dosya ara", "dosyada ara");

        if (searchFiles is not null)
        {
            return new PcCommandPlan
            {
                Kind = PcCommandKind.SearchFiles,
                Argument = searchFiles,
                Label = "Searching files for “" + searchFiles + "”"
            };
        }

        var webSearch = StripPrefix(normalized, "search for", "google", "search the web for", "webde ara", "internette ara", "ara");

        if (webSearch is not null)
        {
            return new PcCommandPlan
            {
                Kind = PcCommandKind.WebSearch,
                Argument = webSearch,
                Label = "Searching the web for “" + webSearch + "”"
            };
        }

        var app = ParseOpenApp(normalized);

        if (!string.IsNullOrWhiteSpace(app))
        {
            var match = FindDesktopShortcut(app);

            return new PcCommandPlan
            {
                Kind = PcCommandKind.OpenApp,
                Argument = app,
                Label = "Opening " + TitleCase(app),
                ShortcutPath = match.Path,
                FoundOnDesktop = match.Path is not null,
                IconX = match.X,
                IconY = match.Y
            };
        }

        return new PcCommandPlan
        {
            Kind = PcCommandKind.Unknown,
            Argument = raw,
            Label = "I did not catch a PC command"
        };
    }

    /// <summary>Runs a parsed plan and reports what happened.</summary>
    public async Task<PcControlResult> ExecuteAsync(PcCommandPlan plan)
    {
        try
        {
            switch (plan.Kind)
            {
                case PcCommandKind.OpenApp:
                    return OpenApp(plan);

                case PcCommandKind.SearchFiles:
                    Process.Start(new ProcessStartInfo("explorer.exe",
                        "search-ms:query=" + Uri.EscapeDataString(plan.Argument)) { UseShellExecute = true });
                    return Succeeded("Searching Explorer for “" + plan.Argument + "”.");

                case PcCommandKind.WebSearch:
                    Process.Start(new ProcessStartInfo(
                        "https://www.google.com/search?q=" + Uri.EscapeDataString(plan.Argument))
                    { UseShellExecute = true });
                    return Succeeded("Searching the web for “" + plan.Argument + "”.");

                case PcCommandKind.VolumeUp:
                    if (!AudioService.IsAvailable)
                    {
                        return Failed("System audio is unavailable.");
                    }

                    AudioService.SetVolume(Math.Min(100, AudioService.GetVolume() + 10));
                    return Succeeded("Volume raised.");

                case PcCommandKind.VolumeDown:
                    if (!AudioService.IsAvailable)
                    {
                        return Failed("System audio is unavailable.");
                    }

                    AudioService.SetVolume(Math.Max(0, AudioService.GetVolume() - 10));
                    return Succeeded("Volume lowered.");

                case PcCommandKind.Mute:
                    if (!AudioService.IsAvailable)
                    {
                        return Failed("System audio is unavailable.");
                    }

                    var muted = AudioService.GetMute();
                    AudioService.SetMute(!muted);
                    return Succeeded(muted ? "Unmuted." : "Muted.");

                case PcCommandKind.PlayPause:
                    await _mediaService.TogglePlayPauseAsync();
                    return Succeeded("Toggled playback.");

                case PcCommandKind.NextTrack:
                    await _mediaService.SkipNextAsync();
                    return Succeeded("Skipped to the next track.");

                case PcCommandKind.PreviousTrack:
                    await _mediaService.SkipPreviousAsync();
                    return Succeeded("Went back a track.");

                case PcCommandKind.Lock:
                    Process.Start(new ProcessStartInfo("rundll32.exe", "user32.dll,LockWorkStation")
                    { UseShellExecute = false });
                    return Succeeded("Locking the PC.");

                case PcCommandKind.Sleep:
                    Process.Start(new ProcessStartInfo("rundll32.exe", "powrprof.dll,SetSuspendState 0,1,0")
                    { UseShellExecute = false });
                    return Succeeded("Going to sleep.");

                default:
                    return Failed("Try “open Chrome”, “volume up”, “search files for invoice” or “lock”.");
            }
        }
        catch (Exception ex)
        {
            return Failed("Command failed: " + ex.Message);
        }
    }

    private PcControlResult OpenApp(PcCommandPlan plan)
    {
        if (!string.IsNullOrWhiteSpace(plan.ShortcutPath) && File.Exists(plan.ShortcutPath))
        {
            Process.Start(new ProcessStartInfo(plan.ShortcutPath) { UseShellExecute = true });
            return Succeeded("Opened " + TitleCase(plan.Argument) + " from the desktop.");
        }

        var executable = ResolveExecutable(plan.Argument);

        if (!string.IsNullOrWhiteSpace(executable))
        {
            Process.Start(new ProcessStartInfo(executable) { UseShellExecute = true });
            return Succeeded("Opened " + TitleCase(plan.Argument) + ".");
        }

        // Last resort: let the shell resolve an App Paths entry or a Store app alias.
        Process.Start(new ProcessStartInfo(plan.Argument) { UseShellExecute = true });
        return Succeeded("Asked Windows to open " + TitleCase(plan.Argument) + ".");
    }

    private static PcControlResult Succeeded(string message) => new() { Success = true, Message = message };

    private static PcControlResult Failed(string message) => new() { Success = false, Message = message };

    private static bool Matches(string value, params string[] candidates) =>
        candidates.Any(candidate => value.Equals(candidate, StringComparison.Ordinal));

    private static bool ContainsAny(string value, params string[] fragments) =>
        fragments.Any(fragment => value.Contains(fragment, StringComparison.Ordinal));

    private static string? StripPrefix(string value, params string[] prefixes)
    {
        foreach (var prefix in prefixes)
        {
            if (value.StartsWith(prefix + " ", StringComparison.Ordinal))
            {
                var rest = value[(prefix.Length + 1)..].Trim();
                return rest.Length == 0 ? null : rest;
            }
        }

        return null;
    }

    private static string? ParseOpenApp(string value)
    {
        foreach (var prefix in new[] { "open the app", "open app", "open", "launch", "start", "run", "başlat" })
        {
            if (value.StartsWith(prefix + " ", StringComparison.Ordinal))
            {
                var rest = value[(prefix.Length + 1)..].Trim();

                if (rest.StartsWith("the ", StringComparison.Ordinal))
                {
                    rest = rest[4..];
                }

                return rest.Length == 0 ? null : rest;
            }
        }

        foreach (var suffix in new[] { " aç", " aç.", " uygulamasını aç", " başlat" })
        {
            if (value.EndsWith(suffix, StringComparison.Ordinal))
            {
                var rest = value[..^suffix.Length].Trim();
                return rest.Length == 0 ? null : rest;
            }
        }

        return null;
    }

    /// <summary>
    /// Finds a .lnk/.exe on the user or common desktop whose name matches the request and
    /// returns an approximate icon position from the desktop grid.
    /// </summary>
    private static (string? Path, double X, double Y) FindDesktopShortcut(string app)
    {
        var query = NormalizeName(app);

        foreach (var directory in DesktopDirectories())
        {
            try
            {
                var files = Directory.EnumerateFiles(directory)
                    .Where(path =>
                        path.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase) ||
                        path.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ||
                        path.EndsWith(".url", StringComparison.OrdinalIgnoreCase))
                    .OrderBy(path => Path.GetFileName(path), StringComparer.OrdinalIgnoreCase)
                    .ToList();

                for (var index = 0; index < files.Count; index++)
                {
                    var name = NormalizeName(Path.GetFileNameWithoutExtension(files[index]));

                    if (name == query || name.Contains(query, StringComparison.Ordinal) ||
                        query.Contains(name, StringComparison.Ordinal))
                    {
                        var (x, y) = ApproximateIconPosition(index, files.Count);
                        return (files[index], x, y);
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.WriteLine("AuraBar desktop scan failed: " + ex.Message);
            }
        }

        return (null, 0, 0);
    }

    private static IEnumerable<string> DesktopDirectories()
    {
        var user = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        var common = Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory);

        if (Directory.Exists(user))
        {
            yield return user;
        }

        if (Directory.Exists(common) && !string.Equals(user, common, StringComparison.OrdinalIgnoreCase))
        {
            yield return common;
        }
    }

    private static (double X, double Y) ApproximateIconPosition(int index, int count)
    {
        var area = SystemParameters.WorkArea;
        var rows = Math.Max(1, (int)((area.Height - 80) / 100));
        var column = index / rows;
        var row = index % rows;

        return (
            area.Left + 46 + column * 96,
            area.Top + 40 + row * 100);
    }

    private static string NormalizeName(string value)
    {
        var name = Path.GetFileNameWithoutExtension(value).ToLowerInvariant();

        foreach (var noise in new[] { " - shortcut", " shortcut", " (x64)", " x64", " desktop" })
        {
            name = name.Replace(noise, string.Empty, StringComparison.Ordinal);
        }

        return new string(name.Where(char.IsLetterOrDigit).ToArray());
    }

    private static string TitleCase(string value) =>
        CultureInfo.CurrentCulture.TextInfo.ToTitleCase(value.Trim());

    /// <summary>Looks for the app in App Paths, Start Menu shortcuts and PATH.</summary>
    private static string? ResolveExecutable(string app)
    {
        var name = app.Trim();

        if (name.Length == 0)
        {
            return null;
        }

        if (File.Exists(name))
        {
            return name;
        }

        var candidates = new[] { name, name + ".exe", name + ".url" };

        foreach (var candidate in candidates)
        {
            var appPath = ReadAppPath(candidate);

            if (!string.IsNullOrWhiteSpace(appPath) && File.Exists(appPath))
            {
                return appPath;
            }
        }

        foreach (var directory in StartMenuDirectories())
        {
            try
            {
                var shortcut = Directory
                    .EnumerateFiles(directory, "*.lnk", SearchOption.AllDirectories)
                    .FirstOrDefault(path => NormalizeName(Path.GetFileNameWithoutExtension(path))
                        .Contains(NormalizeName(name), StringComparison.Ordinal));

                if (shortcut is not null)
                {
                    return shortcut;
                }
            }
            catch
            {
                // A locked Start Menu folder is not fatal.
            }
        }

        var pathVariable = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;

        foreach (var folder in pathVariable.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            foreach (var candidate in new[] { name, name + ".exe", name + ".cmd", name + ".bat" })
            {
                try
                {
                    var full = Path.Combine(folder.Trim(), candidate);

                    if (File.Exists(full))
                    {
                        return full;
                    }
                }
                catch
                {
                    // Ignore malformed PATH entries.
                }
            }
        }

        return null;
    }

    private static string? ReadAppPath(string executable)
    {
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            try
            {
                using var key = hive.OpenSubKey(
                    @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + executable);

                if (key?.GetValue(null) is string value && value.Length > 0)
                {
                    return value.Trim('"');
                }
            }
            catch
            {
                // Registry access can be denied for machine-wide keys.
            }
        }

        return null;
    }

    private static IEnumerable<string> StartMenuDirectories()
    {
        yield return Environment.GetFolderPath(Environment.SpecialFolder.StartMenu);
        yield return Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu);
    }

    private void DisposeRecognizer()
    {
        if (_recognizer is null)
        {
            return;
        }

        try
        {
            _recognizer.SpeechRecognized -= OnSpeechRecognized;
            _recognizer.RecognizeCompleted -= OnRecognizeCompleted;
            _recognizer.Dispose();
        }
        catch
        {
            // Disposal races with the recogniser thread; nothing else to do.
        }

        _recognizer = null;
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        DisposeRecognizer();
    }
}
