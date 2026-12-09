using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Collections.Specialized;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Windows;
using System.Windows.Threading;
using AuraBar.Models;
using AuraBar.Services;
using AuraBar.ViewModels;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace AuraBar.UI;

/// <summary>
/// Two-way bridge between the liquid-glass web front end and the existing C# services.
/// The web layer owns all visuals; this class owns state serialisation and command dispatch.
/// </summary>
public sealed class WebBridge : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly WebView2CompositionControl _webView;
    private readonly MainViewModel _viewModel;
    private readonly SettingsService _settingsService;
    private readonly ChatHistoryService _chatHistory;
    private readonly DispatcherTimer _pushTimer;
    private readonly Dispatcher _dispatcher;

    private bool _ready;
    private bool _dirty = true;
    private bool _disposed;

    public WebBridge(
        WebView2CompositionControl webView,
        MainViewModel viewModel,
        SettingsService settingsService,
        ChatHistoryService chatHistory)
    {
        _webView = webView;
        _viewModel = viewModel;
        _settingsService = settingsService;
        _chatHistory = chatHistory;
        _dispatcher = webView.Dispatcher;

        _pushTimer = new DispatcherTimer(DispatcherPriority.Background, _dispatcher)
        {
            Interval = TimeSpan.FromMilliseconds(60)
        };
        _pushTimer.Tick += OnPushTick;

        _viewModel.PropertyChanged += OnViewModelPropertyChanged;
        _viewModel.PcActionStarted += OnPcActionStarted;
        _viewModel.ShelfFiles.CollectionChanged += OnCollectionChanged;
        _viewModel.ClipboardItems.CollectionChanged += OnCollectionChanged;
        _viewModel.Profiles.CollectionChanged += OnCollectionChanged;

        _pushTimer.Start();
    }

    /// <summary>Raised when the web layer asks the native window to grow or shrink.</summary>
    public event Action<double, double>? ResizeRequested;

    /// <summary>Raised when a shelf row should start a native file drag so it can be dropped into Explorer.</summary>
    public event Action<string>? FileDragRequested;

    /// <summary>Raised when the web layer asks for the dedicated Settings window.</summary>
    public event Action? SettingsRequested;

    /// <summary>Raised when the chat header's pop-out button is pressed.</summary>
    public event Action? ChatDetachRequested;

    /// <summary>True while the expanded workspace is open, mirrored from the web layer.</summary>
    public bool IsExpanded { get; private set; }

    /// <summary>Boots the WebView2 runtime, maps the bundled wwwroot folder and loads the UI.</summary>
    public async System.Threading.Tasks.Task InitializeAsync()
    {
        var dataFolder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "AuraBar",
            "WebView2");

        Directory.CreateDirectory(dataFolder);

        // Chromium's native occlusion calculation can hide a transparent WPF host behind
        // other windows, which looks like an invisible notch on some Intel UHD machines.
        var options = new CoreWebView2EnvironmentOptions("--disable-features=CalculateNativeWinOcclusion");
        var environment = await CoreWebView2Environment.CreateAsync(null, dataFolder, options);
        await _webView.EnsureCoreWebView2Async(environment);

        // Must be applied after the controller exists, otherwise the composition surface
        // can keep an opaque black backdrop on driver combinations that ignore the XAML value.
        _webView.DefaultBackgroundColor = System.Drawing.Color.Transparent;

        var core = _webView.CoreWebView2;

        var webRoot = EnsureWebRoot();

        if (!File.Exists(Path.Combine(webRoot, "index.html")))
        {
            throw new FileNotFoundException(
                "AuraBar could not find its web assets next to the executable.",
                Path.Combine(webRoot, "index.html"));
        }

        core.SetVirtualHostNameToFolderMapping(
            "aurabar.local",
            webRoot,
            CoreWebView2HostResourceAccessKind.Allow);

        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.Settings.IsPinchZoomEnabled = false;
        core.Settings.IsSwipeNavigationEnabled = false;

        core.WebMessageReceived += OnWebMessageReceived;
        core.NavigationCompleted += (_, _) => _dirty = true;

        _webView.ZoomFactor = 1.0;
        _webView.Source = new Uri("https://aurabar.local/index.html");
    }

    /// <summary>
    /// Returns the folder that holds index.html. Development builds use the copied wwwroot;
    /// the single-file release has no side-by-side folder, so the embedded copies are
    /// extracted into the user's local app data first.
    /// </summary>
    private static string EnsureWebRoot()
    {
        var bundled = Path.Combine(AppContext.BaseDirectory, "wwwroot");

        if (File.Exists(Path.Combine(bundled, "index.html")))
        {
            return bundled;
        }

        var extracted = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "AuraBar",
            "web");

        var assembly = typeof(WebBridge).Assembly;
        var resources = assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith("web/", StringComparison.Ordinal))
            .ToArray();

        if (resources.Length == 0)
        {
            return bundled;
        }

        foreach (var resource in resources)
        {
            var relative = resource["web/".Length..].Replace('/', Path.DirectorySeparatorChar);
            var target = Path.Combine(extracted, relative);

            Directory.CreateDirectory(Path.GetDirectoryName(target)!);

            using var source = assembly.GetManifestResourceStream(resource);
            using var destination = File.Create(target);
            source?.CopyTo(destination);
        }

        return extracted;
    }

    /// <summary>Tells the front end to bloom open a specific workspace tab.</summary>
    public void OpenTab(string tab)
    {
        Post(new { type = "open", payload = new { tab } });
    }

    /// <summary>Tells the front end to collapse back into the idle capsule.</summary>
    public void Collapse()
    {
        Post(new { type = "collapse" });
    }

    /// <summary>Pushes a fresh snapshot immediately (used after drag/drop).</summary>
    public void Refresh() => PushState();

    private void OnPushTick(object? sender, EventArgs e)
    {
        if (!_ready || !_dirty || _disposed)
        {
            return;
        }

        _dirty = false;
        PushState();
    }

    private void OnViewModelPropertyChanged(object? sender, PropertyChangedEventArgs e) => _dirty = true;

    private void OnCollectionChanged(object? sender, NotifyCollectionChangedEventArgs e) => _dirty = true;

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        JsonDocument document;

        try
        {
            document = JsonDocument.Parse(e.WebMessageAsJson);
        }
        catch (JsonException)
        {
            return;
        }

        using (document)
        {
            var root = document.RootElement;
            var type = ReadString(root, "type");

            if (string.IsNullOrWhiteSpace(type))
            {
                return;
            }

            var payload = root.TryGetProperty("payload", out var element) ? element : default;

            try
            {
                HandleMessage(type, payload);
            }
            catch (Exception ex)
            {
                _viewModel.StatusMessage = "UI action failed: " + ex.Message;
            }
        }
    }

    private void HandleMessage(string type, JsonElement payload)
    {
        switch (type)
        {
            case "ready":
                _ready = true;
                PushState();
                break;

            case "resize":
                var width = Math.Clamp(ReadNumber(payload, "width", 420), 320, 900);
                var height = Math.Clamp(ReadNumber(payload, "height", 150), 96, 900);
                IsExpanded = ReadBool(payload, "expanded") || height > 220;
                ResizeRequested?.Invoke(width, height);
                break;

            case "capture":
                _ = CaptureAsync();
                break;

            case "ask":
                var prompt = ReadString(payload, "prompt");
                var context = ReadString(payload, "text");
                var history = ReadHistory(payload);

                if (!string.IsNullOrWhiteSpace(context))
                {
                    _viewModel.CapturedText = context;
                }

                if (history.Count > 0)
                {
                    _ = _viewModel.AskInConversationAsync(prompt ?? string.Empty, history);
                }
                else
                {
                    _viewModel.Prompt = prompt ?? string.Empty;
                    _viewModel.AskCommand.Execute(null);
                }

                break;

            case "quick":
                HandleQuickAction(ReadString(payload, "action"));
                break;

            case "stop":
                _viewModel.StopStreamingCommand.Execute(null);
                break;

            case "copy":
                var copyText = ReadString(payload, "text") ?? string.Empty;
                _viewModel.StatusMessage = TrySetClipboard(copyText)
                    ? "Copied to clipboard"
                    : "Clipboard is busy — try again.";
                break;

            case "clear-ai":
                _viewModel.ClearCommand.Execute(null);
                break;

            case "clear-selection":
                _viewModel.ClearSelectionCommand.Execute(null);
                break;

            case "chats":
                PostChats();
                break;

            case "chat-save":
                SaveChat(payload);
                break;

            case "chat-delete":
                _chatHistory.Delete(ReadString(payload, "id"));
                PostChats();
                break;

            case "tab":
                HandleTab(ReadString(payload, "tab"));
                break;

            case "volume":
                _viewModel.Volume = Math.Clamp(ReadNumber(payload, "value", _viewModel.Volume), 0, 100);
                break;

            case "mute":
                _viewModel.ToggleMuteCommand.Execute(null);
                break;

            case "media":
                HandleMedia(ReadString(payload, "action"));
                break;

            case "files-ask":
                _viewModel.AskAboutFileCommand.Execute(FindShelfFile(ReadString(payload, "path")));
                break;

            case "files-remove":
                _viewModel.RemoveFileCommand.Execute(FindShelfFile(ReadString(payload, "path")));
                break;

            case "files-clear":
                _viewModel.ClearFilesCommand.Execute(null);
                break;

            case "file-drag":
                var dragPath = ReadString(payload, "path");
                if (!string.IsNullOrWhiteSpace(dragPath) && File.Exists(dragPath))
                {
                    FileDragRequested?.Invoke(dragPath);
                }

                break;

            case "clips-copy":
                _viewModel.CopyClipboardEntryCommand.Execute(FindClip(ReadString(payload, "text")));
                break;

            case "clips-ask":
                _viewModel.AskClipboardEntryCommand.Execute(FindClip(ReadString(payload, "text")));
                break;

            case "clips-remove":
                _viewModel.RemoveClipboardEntryCommand.Execute(FindClip(ReadString(payload, "text")));
                break;

            case "clips-clear":
                _viewModel.ClearClipboardHistoryCommand.Execute(null);
                break;

            case "clipboard-toggle":
                _viewModel.ClipboardHistoryEnabled = ReadBool(payload, "enabled", !_viewModel.ClipboardHistoryEnabled);
                break;

            case "profile-add":
                _viewModel.AddProfileCommand.Execute(ReadString(payload, "preset") ?? "custom");
                break;

            case "profile-activate":
                _viewModel.ActivateProfileCommand.Execute(FindProfile(ReadString(payload, "id")));
                break;

            case "profile-remove":
                _viewModel.RemoveProfileCommand.Execute(FindProfile(ReadString(payload, "id")));
                break;

            case "profile-save":
                SaveProfile(payload);
                break;

            case "appearance":
                ApplyAppearance(payload);
                break;

            case "update-check":
                _viewModel.CheckForUpdatesCommand.Execute(null);
                break;

            case "update-install":
                _viewModel.InstallUpdateCommand.Execute(null);
                break;

            case "update-dismiss":
                _viewModel.DismissUpdateCommand.Execute(null);
                break;

            case "exit":
                Application.Current?.Shutdown();
                break;

            case "open-settings":
                SettingsRequested?.Invoke();
                break;

            case "chat-detach":
                ChatDetachRequested?.Invoke();
                break;

            case "voice-toggle":
                _viewModel.ToggleVoiceCommand.Execute(null);
                break;

            case "voice-enabled":
                _viewModel.VoiceControlEnabled = ReadBool(payload, "enabled", !_viewModel.VoiceControlEnabled);
                break;

            case "pc-command":
                var command = ReadString(payload, "text") ?? string.Empty;
                _ = _viewModel.RunPcCommandAsync(command);
                break;

            case "behavior":
                ApplyBehavior(payload);
                break;

        }

        _dirty = true;
    }

    private void HandleQuickAction(string? action)
    {
        switch ((action ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "summarize":
                _viewModel.SummarizeCommand.Execute(null);
                break;

            case "translate":
                _viewModel.TranslateCommand.Execute(null);
                break;

            case "explain":
            case "explain-code":
                _viewModel.ExplainCodeCommand.Execute(null);
                break;

            default:
                _viewModel.AskCommand.Execute(null);
                break;
        }
    }

    private void HandleTab(string? tab)
    {
        if (string.IsNullOrWhiteSpace(tab))
        {
            return;
        }

        switch (tab.Trim().ToLowerInvariant())
        {
            case "ai":
                _viewModel.ActiveTab = NotchTab.Ai;
                break;

            case "files":
            case "shelf":
                _viewModel.ActiveTab = NotchTab.Shelf;
                break;

            case "clips":
            case "clipboard":
                _viewModel.ActiveTab = NotchTab.Clipboard;
                break;

            case "media":
                _viewModel.ActiveTab = NotchTab.Media;
                break;

            case "settings":
                _viewModel.ActiveTab = NotchTab.Settings;
                break;
        }
    }

    private void HandleMedia(string? action)
    {
        switch ((action ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "playpause":
                _viewModel.TogglePlayPauseCommand.Execute(null);
                break;

            case "next":
                _viewModel.NextCommand.Execute(null);
                break;

            case "previous":
                _viewModel.PreviousCommand.Execute(null);
                break;

            case "screenshot":
                _viewModel.CaptureScreenshotCommand.Execute(null);
                break;
        }
    }

    private void SaveProfile(JsonElement payload)
    {
        var item = FindProfile(ReadString(payload, "id"));

        if (item is null)
        {
            _viewModel.StatusMessage = "Select a profile first.";
            return;
        }

        item.Name = ReadString(payload, "name") ?? item.Name;
        item.BaseUrl = ReadString(payload, "baseUrl") ?? item.BaseUrl;
        item.ModelName = ReadString(payload, "model") ?? item.ModelName;

        var apiKey = ReadString(payload, "apiKey");
        if (apiKey is not null)
        {
            item.ApiKey = apiKey;
        }

        var kind = ReadString(payload, "kind");
        if (!string.IsNullOrWhiteSpace(kind))
        {
            item.Kind = string.Equals(kind, "anthropic", StringComparison.OrdinalIgnoreCase)
                ? AiProfileKind.Anthropic
                : AiProfileKind.OpenAiCompatible;
        }

        _viewModel.SaveSettingsCommand.Execute(null);
        _viewModel.StatusMessage = item.Name + " profile saved";
    }

    private void ApplyBehavior(JsonElement payload)
    {
        if (payload.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        if (payload.TryGetProperty("autoCollapseSeconds", out var seconds) && seconds.TryGetInt32(out var value))
        {
            _viewModel.AutoCollapseSeconds = value;
        }

        if (payload.TryGetProperty("autoHoverExpand", out var hover) &&
            hover.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            _viewModel.AutoHoverExpand = hover.GetBoolean();
        }
    }

    private void OnPcActionStarted(object? sender, PcCommandPlan plan)
    {
        Post(new
        {
            type = "pc-action",
            payload = new
            {
                kind = plan.Kind.ToString(),
                label = plan.Label,
                argument = plan.Argument,
                fromDesktop = plan.FoundOnDesktop,
                x = plan.IconX,
                y = plan.IconY
            }
        });
    }

    private void ApplyAppearance(JsonElement payload)
    {
        switch ((ReadString(payload, "shape") ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "notch":
                _viewModel.IsNotchShape = true;
                break;

            case "island":
                _viewModel.IsIslandShape = true;
                break;
        }

        switch ((ReadString(payload, "size") ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "compact":
                _viewModel.IsCompactSize = true;
                break;

            case "normal":
                _viewModel.IsNormalSize = true;
                break;

            case "wide":
                _viewModel.IsWideSize = true;
                break;
        }

        var theme = ReadString(payload, "accent");
        switch ((theme ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "cyber":
                _viewModel.IsThemeCyber = true;
                break;

            case "amber":
                _viewModel.IsThemeAmber = true;
                break;

            case "deepseek":
                _viewModel.IsThemeDeepSeek = true;
                break;

            case "emerald":
                _viewModel.IsThemeEmerald = true;
                break;

            case "stealth":
                _viewModel.IsThemeStealth = true;
                break;
        }

        if (payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty("opacity", out var opacity) &&
            opacity.TryGetDouble(out var value))
        {
            _viewModel.BackgroundOpacity = Math.Clamp(value, 0.35, 1.0);
        }

        if (payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty("mascot", out var mascot) &&
            mascot.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            _viewModel.MascotEnabled = mascot.GetBoolean();
        }

        var personality = ReadString(payload, "personality");
        switch ((personality ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "calm":
                _viewModel.IsCalmPersonality = true;
                break;

            case "playful":
                _viewModel.IsPlayfulPersonality = true;
                break;

            case "chatty":
                _viewModel.IsChattyPersonality = true;
                break;
        }

        if (payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty("clipboard", out var clipboard) &&
            clipboard.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            _viewModel.ClipboardHistoryEnabled = clipboard.GetBoolean();
        }

        var glass = ReadString(payload, "glass");
        if (!string.IsNullOrWhiteSpace(glass))
        {
            _viewModel.GlassMode = glass.Trim().ToLowerInvariant() switch
            {
                GlassModes.Light => GlassModes.Light,
                GlassModes.PureOled => GlassModes.PureOled,
                GlassModes.CleanLiquid => GlassModes.CleanLiquid,
                _ => GlassModes.Dark
            };
        }

        var liquidPreset = ReadString(payload, "liquidPreset");
        if (!string.IsNullOrWhiteSpace(liquidPreset))
        {
            _viewModel.LiquidPreset = liquidPreset.Trim().ToLowerInvariant() switch
            {
                LiquidPresets.Prism => LiquidPresets.Prism,
                LiquidPresets.Velvet => LiquidPresets.Velvet,
                _ => LiquidPresets.Hydro
            };
        }

        if (payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty("foley", out var foley) &&
            foley.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            _viewModel.FoleyEnabled = foley.GetBoolean();
        }
    }

    private async System.Threading.Tasks.Task CaptureAsync()
    {
        await _viewModel.CaptureSelectionAsync();
        _dirty = true;
    }

    private AiProfileItem? FindProfile(string? id) =>
        string.IsNullOrWhiteSpace(id)
            ? _viewModel.SelectedProfile
            : _viewModel.Profiles.FirstOrDefault(item => string.Equals(item.Id, id, StringComparison.Ordinal));

    private ShelfFile? FindShelfFile(string? path) =>
        string.IsNullOrWhiteSpace(path)
            ? null
            : _viewModel.ShelfFiles.FirstOrDefault(file =>
                string.Equals(file.Path, path, StringComparison.OrdinalIgnoreCase));

    private ClipboardEntry? FindClip(string? text) =>
        string.IsNullOrWhiteSpace(text)
            ? null
            : _viewModel.ClipboardItems.FirstOrDefault(entry =>
                string.Equals(entry.Text, text, StringComparison.Ordinal));

    private static bool TrySetClipboard(string text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return false;
        }

        for (var attempt = 0; attempt < 5; attempt++)
        {
            try
            {
                Clipboard.SetText(text);
                return true;
            }
            catch (Exception)
            {
                Thread.Sleep(30);
            }
        }

        return false;
    }

    private void SaveChat(JsonElement payload)
    {
        var turns = new List<ChatTurn>();

        if (payload.ValueKind == JsonValueKind.Object &&
            payload.TryGetProperty("messages", out var array) &&
            array.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in array.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                var content = ReadString(item, "content");
                if (string.IsNullOrWhiteSpace(content))
                {
                    continue;
                }

                var role = ReadString(item, "role");
                var at = ReadString(item, "at");

                turns.Add(new ChatTurn
                {
                    Role = string.Equals(role, "assistant", StringComparison.OrdinalIgnoreCase)
                        ? "assistant"
                        : "user",
                    Content = content,
                    At = DateTimeOffset.TryParse(at, out var parsed) ? parsed : DateTimeOffset.Now
                });
            }
        }

        var session = _chatHistory.Upsert(
            ReadString(payload, "id"),
            ReadString(payload, "title"),
            ReadString(payload, "provider"),
            turns);

        Post(new
        {
            type = "chat-saved",
            payload = new { id = session.Id, title = session.Title, updatedAt = session.UpdatedAt }
        });

        PostChats();
    }

    private void PostChats()
    {
        var sessions = _chatHistory.Sessions.Select(session => new
        {
            id = session.Id,
            title = session.Title,
            provider = session.Provider,
            createdAt = session.CreatedAt,
            updatedAt = session.UpdatedAt,
            messages = session.Messages.Select(turn => new
            {
                role = turn.Role,
                content = turn.Content,
                at = turn.At
            })
        }).ToArray();

        Post(new { type = "chats", payload = new { sessions } });
    }

    private static List<AiMessage> ReadHistory(JsonElement payload)
    {
        var history = new List<AiMessage>();

        if (payload.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("history", out var array) ||
            array.ValueKind != JsonValueKind.Array)
        {
            return history;
        }

        foreach (var item in array.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var content = ReadString(item, "content");
            if (string.IsNullOrWhiteSpace(content))
            {
                continue;
            }

            var role = ReadString(item, "role");
            history.Add(string.Equals(role, "assistant", StringComparison.OrdinalIgnoreCase)
                ? AiMessage.Assistant(content)
                : AiMessage.User(content));
        }

        return history;
    }

    private void PushState()
    {
        if (_disposed || _webView.CoreWebView2 is null)
        {
            return;
        }

        var settings = _settingsService.Current;

        var state = new
        {
            version = _viewModel.AppVersionText,
            status = _viewModel.StatusMessage,
            ai = new
            {
                streaming = _viewModel.IsStreaming,
                response = _viewModel.Response,
                captured = _viewModel.CapturedText,
                prompt = _viewModel.Prompt
            },
            media = new
            {
                available = _viewModel.IsMediaAvailable,
                playing = _viewModel.IsMediaPlaying,
                title = _viewModel.TrackTitle,
                artist = _viewModel.TrackArtist,
                source = _viewModel.MediaSource
            },
            provider = new
            {
                name = _viewModel.ActiveProviderName,
                detail = _viewModel.ActiveProviderDetail,
                configured = _viewModel.ActiveProfileItem?.IsConfigured == true,
                id = _viewModel.ActiveProfileItem?.Id ?? string.Empty,
                preset = _viewModel.ActiveProfileItem?.Profile.PresetKey ?? "custom"
            },
            activeTab = _viewModel.ActiveTab.ToString().ToLowerInvariant(),
            profiles = _viewModel.Profiles.Select(item => new
            {
                id = item.Id,
                name = item.Name,
                kind = item.Kind == AiProfileKind.Anthropic ? "anthropic" : "openai",
                kindText = item.KindText,
                baseUrl = item.BaseUrl,
                model = item.ModelName,
                apiKey = item.ApiKey,
                preset = item.Profile.PresetKey,
                active = item.IsActive,
                configured = item.IsConfigured
            }),
            files = _viewModel.ShelfFiles.Select(file => new
            {
                path = file.Path,
                name = file.Name,
                detail = file.DetailText,
                @readable = file.CanReadAsText,
                extension = file.Extension
            }),
            clips = _viewModel.ClipboardItems.Select(entry => new
            {
                text = entry.Text,
                preview = entry.Preview,
                meta = entry.MetaText
            }),
            clipboardEnabled = _viewModel.ClipboardHistoryEnabled,
            behavior = new
            {
                autoHoverExpand = _viewModel.AutoHoverExpand,
                autoCollapseSeconds = _viewModel.AutoCollapseSeconds,
                pureOled = _viewModel.IsPureOled
            },
            voice = new
            {
                enabled = _viewModel.VoiceControlEnabled,
                listening = _viewModel.IsVoiceListening,
                status = _viewModel.VoiceStatus
            },
            pc = new
            {
                status = _viewModel.PcStatus
            },
            appearance = new
            {
                shape = settings.NotchShape,
                size = settings.NotchSize,
                accent = settings.AccentTheme,
                opacity = settings.BackgroundOpacity,
                mascot = _viewModel.MascotEnabled,
                personality = _viewModel.MascotPersonality,
                glass = _viewModel.GlassMode,
                liquidPreset = _viewModel.LiquidPreset,
                foley = _viewModel.FoleyEnabled
            },
            update = new
            {
                available = _viewModel.IsUpdateAvailable,
                visible = _viewModel.IsUpdateBannerVisible,
                version = _viewModel.UpdateVersionText,
                status = _viewModel.UpdateStatus,
                busy = _viewModel.IsUpdateBusy
            },
            volume = new
            {
                value = _viewModel.Volume,
                muted = _viewModel.IsMuted,
                available = _viewModel.IsVolumeAvailable
            },
            dragging = _viewModel.IsDraggingFiles
        };

        Post(new { type = "state", payload = state });
    }

    private void Post(object message)
    {
        if (_disposed)
        {
            return;
        }

        var core = _webView.CoreWebView2;

        if (core is null)
        {
            return;
        }

        if (!_dispatcher.CheckAccess())
        {
            _dispatcher.BeginInvoke(new Action(() => Post(message)));
            return;
        }

        try
        {
            core.PostWebMessageAsJson(JsonSerializer.Serialize(message, JsonOptions));
        }
        catch (InvalidOperationException)
        {
            // The WebView2 runtime is shutting down.
        }
    }

    private static string? ReadString(JsonElement element, string name)
    {
        if (element.ValueKind != JsonValueKind.Object || !element.TryGetProperty(name, out var value))
        {
            return null;
        }

        return value.ValueKind == JsonValueKind.String ? value.GetString() : value.ToString();
    }

    private static double ReadNumber(JsonElement element, string name, double fallback)
    {
        if (element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) &&
            value.TryGetDouble(out var number))
        {
            return number;
        }

        return fallback;
    }

    private static bool ReadBool(JsonElement element, string name, bool fallback = false)
    {
        if (element.ValueKind != JsonValueKind.Object || !element.TryGetProperty(name, out var value))
        {
            return fallback;
        }

        return value.ValueKind switch
        {
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            _ => fallback
        };
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _pushTimer.Stop();
        _pushTimer.Tick -= OnPushTick;

        _viewModel.PropertyChanged -= OnViewModelPropertyChanged;
        _viewModel.PcActionStarted -= OnPcActionStarted;
        _viewModel.ShelfFiles.CollectionChanged -= OnCollectionChanged;
        _viewModel.ClipboardItems.CollectionChanged -= OnCollectionChanged;
        _viewModel.Profiles.CollectionChanged -= OnCollectionChanged;

        if (_webView.CoreWebView2 is { } core)
        {
            core.WebMessageReceived -= OnWebMessageReceived;
        }
    }
}
