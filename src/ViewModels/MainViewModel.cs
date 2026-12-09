using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media;
using AuraBar.Core;
using AuraBar.Models;
using AuraBar.Services;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AuraBar.ViewModels;

/// <summary>Tabs inside the expanded notch.</summary>
public enum NotchTab
{
    Ai,
    Shelf,
    Clipboard,
    Media,
    Settings
}

/// <summary>
/// State and commands for the floating bar: the Neo mascot, AI profiles and streaming,
/// the file shelf, clipboard history, media tools, notch appearance and the updater.
/// </summary>
public partial class MainViewModel : ObservableObject, IDisposable
{
    private const string SystemPrompt =
        "You are AuraBar, a concise assistant living in a tiny floating bar on Windows. " +
        "Answer in plain text with short paragraphs or tight bullet points. " +
        "Never repeat the user's instructions back to them.";

    private static readonly Brush SuccessBrush = Frozen(Color.FromRgb(0x5B, 0xE7, 0xA8));
    private static readonly Brush WarnBrush = Frozen(Color.FromRgb(0xF2, 0xB4, 0x5A));

    private readonly SettingsService _settingsService;
    private readonly AiService _aiService;
    private readonly MediaService _mediaService;
    private readonly TextCaptureService _textCaptureService;
    private readonly ClipboardService _clipboardService;
    private readonly UpdateService _updateService;
    private readonly PcControlService _pcControlService;

    private CancellationTokenSource? _streamCancellation;
    private CancellationTokenSource? _updateCancellation;
    private UpdateInfo? _latestUpdate;
    private bool _initializing = true;
    private bool _suppressVolume;
    private bool _disposed;

    [ObservableProperty]
    private string _idleText = "Ready";

    [ObservableProperty]
    private string _idleSubText = "Tap Neo · drop a file";

    [ObservableProperty]
    private string _trackTitle = "Nothing playing";

    [ObservableProperty]
    private string _trackArtist = "Start something in Spotify, Chrome or Groove";

    [ObservableProperty]
    private string _mediaSource = "Windows media";

    [ObservableProperty]
    private string _playPauseGlyph = "\uE768";

    [ObservableProperty]
    private bool _isMediaAvailable;

    [ObservableProperty]
    private bool _isMediaPlaying;

    [ObservableProperty]
    private string _capturedText = string.Empty;

    [ObservableProperty]
    private string _response = string.Empty;

    [ObservableProperty]
    private string _prompt = string.Empty;

    [ObservableProperty]
    private bool _isStreaming;

    [ObservableProperty]
    private string _statusMessage = "Ready";

    [ObservableProperty]
    private NotchTab _activeTab = NotchTab.Ai;

    [ObservableProperty]
    private bool _isProviderMenuOpen;

    // ---- AI profiles ------------------------------------------------------

    [ObservableProperty]
    private AiProfileItem? _activeProfileItem;

    [ObservableProperty]
    private AiProfileItem? _selectedProfile;

    // ---- Mascot -----------------------------------------------------------

    [ObservableProperty]
    private bool _mascotEnabled = true;

    [ObservableProperty]
    private string _mascotPersonality = MascotPersonalities.Playful;

    [ObservableProperty]
    private bool _isDraggingFiles;

    // ---- Appearance -------------------------------------------------------

    [ObservableProperty]
    private double _backgroundOpacity = 0.92;

    [ObservableProperty]
    private Brush _accentBrush = Brushes.Cyan;

    [ObservableProperty]
    private Brush _shellBackgroundBrush = Brushes.Black;

    [ObservableProperty]
    private Brush _shellBorderBrush = Brushes.Transparent;

    [ObservableProperty]
    private CornerRadius _shellCornerRadius = new(0, 0, 20, 20);

    [ObservableProperty]
    private double _idleWidth = 312;

    [ObservableProperty]
    private double _idleHeight = 50;

    [ObservableProperty]
    private bool _isNotchAttached = true;

    [ObservableProperty]
    private string _glassMode = GlassModes.Dark;

    [ObservableProperty]
    private string _liquidPreset = LiquidPresets.Hydro;

    [ObservableProperty]
    private bool _foleyEnabled = true;

    // ---- Media tools ------------------------------------------------------

    [ObservableProperty]
    private double _volume = 50;

    [ObservableProperty]
    private bool _isMuted;

    // ---- Shelf and clipboard ---------------------------------------------

    [ObservableProperty]
    private bool _clipboardHistoryEnabled = true;

    // ---- Updates ----------------------------------------------------------

    [ObservableProperty]
    private bool _checkForUpdatesOnStartup = true;

    [ObservableProperty]
    private bool _isUpdateAvailable;

    [ObservableProperty]
    private bool _isUpdateBannerVisible;

    [ObservableProperty]
    private bool _isCheckingForUpdates;

    [ObservableProperty]
    private bool _isDownloadingUpdate;

    [ObservableProperty]
    private string _updateVersionText = string.Empty;

    [ObservableProperty]
    private string _updateStatus = "Not checked yet";

    // ---- Behaviour --------------------------------------------------------

    [ObservableProperty]
    private bool _autoHoverExpand = true;

    [ObservableProperty]
    private int _autoCollapseSeconds = AppSettings.DefaultAutoCollapseSeconds;

    [ObservableProperty]
    private bool _voiceControlEnabled;

    [ObservableProperty]
    private bool _isVoiceListening;

    [ObservableProperty]
    private string _voiceStatus = "Voice is off";

    [ObservableProperty]
    private bool _isPureOled;

    [ObservableProperty]
    private string _pcStatus = "Ready";

    /// <summary>Raised when a PC command is accepted so the web layer can animate Neo.</summary>
    public event EventHandler<PcCommandPlan>? PcActionStarted;

    /// <summary>Raised after a rebind so the window can re-register global shortcuts.</summary>
    public event EventHandler? HotkeysChanged;

    public MainViewModel(
        SettingsService settingsService,
        AiService aiService,
        MediaService mediaService,
        TextCaptureService textCaptureService,
        ClipboardService clipboardService,
        UpdateService updateService,
        PcControlService pcControlService)
    {
        _settingsService = settingsService;
        _aiService = aiService;
        _mediaService = mediaService;
        _textCaptureService = textCaptureService;
        _clipboardService = clipboardService;
        _updateService = updateService;
        _pcControlService = pcControlService;

        Profiles = new ObservableCollection<AiProfileItem>();
        ShelfFiles = new ObservableCollection<ShelfFile>();
        ClipboardItems = new ObservableCollection<ClipboardEntry>();

        var settings = settingsService.Current;

        MascotEnabled = settings.MascotEnabled;
        MascotPersonality = settings.MascotPersonality;
        ClipboardHistoryEnabled = settings.ClipboardHistoryEnabled;
        CheckForUpdatesOnStartup = settings.CheckForUpdatesOnStartup;
        BackgroundOpacity = settings.BackgroundOpacity;
        GlassMode = settings.GlassMode;
        LiquidPreset = settings.LiquidPreset;
        FoleyEnabled = settings.FoleyEnabled;
        AutoHoverExpand = settings.AutoHoverExpand;
        AutoCollapseSeconds = settings.AutoCollapseSeconds;
        VoiceControlEnabled = settings.VoiceControlEnabled;
        IsPureOled = settings.GlassMode == GlassModes.PureOled;

        LoadProfiles();
        RefreshShellVisuals();

        _suppressVolume = true;
        Volume = AudioService.GetVolume();
        IsMuted = AudioService.GetMute();
        _suppressVolume = false;

        _initializing = false;

        _mediaService.MediaChanged += OnMediaChanged;
        _clipboardService.HistoryChanged += OnClipboardHistoryChanged;
        _pcControlService.VoiceStatusChanged += OnVoiceStatusChanged;
        _pcControlService.PhraseRecognized += OnPhraseRecognized;

        if (_mediaService.Current.HasSession)
        {
            OnMediaChanged(this, _mediaService.Current);
        }

        if (ClipboardHistoryEnabled)
        {
            _clipboardService.Start();
        }
    }

    public ObservableCollection<AiProfileItem> Profiles { get; }

    public ObservableCollection<ShelfFile> ShelfFiles { get; }

    public ObservableCollection<ClipboardEntry> ClipboardItems { get; }

    public bool HasApiKey => ActiveProfileItem?.IsConfigured == true;

    public string AppVersionText => "v" + UpdateService.CurrentVersionText;

    /// <summary>Repository the updater resolves at runtime (assembly metadata or git remote).</summary>
    public string RepositoryUrl => _updateService.RepositoryUrl;

    public string UpdateBannerTitle => $"New version {UpdateVersionText} is available!";

    public string UpdateBannerMessage =>
        $"You're on {AppVersionText}. AuraBar downloads the new build, replaces itself and restarts.";

    public bool IsUpdateBusy => IsCheckingForUpdates || IsDownloadingUpdate;

    public string ActiveProviderName => ActiveProfileItem?.Name ?? "No provider";

    public string ActiveProviderDetail =>
        ActiveProfileItem is null
            ? "add a profile"
            : IsStreaming
                ? "streaming…"
                : ActiveProfileItem.IsConfigured
                    ? "ready"
                    : "add API key";

    public Brush ProviderStatusBrush =>
        IsStreaming ? AccentBrush : ActiveProfileItem?.IsConfigured == true ? SuccessBrush : WarnBrush;

    public bool IsAiTab
    {
        get => ActiveTab == NotchTab.Ai;
        set { if (value) ActiveTab = NotchTab.Ai; }
    }

    public bool IsShelfTab
    {
        get => ActiveTab == NotchTab.Shelf;
        set { if (value) ActiveTab = NotchTab.Shelf; }
    }

    public bool IsClipboardTab
    {
        get => ActiveTab == NotchTab.Clipboard;
        set { if (value) ActiveTab = NotchTab.Clipboard; }
    }

    public bool IsMediaTab
    {
        get => ActiveTab == NotchTab.Media;
        set { if (value) ActiveTab = NotchTab.Media; }
    }

    public bool IsSettingsTab
    {
        get => ActiveTab == NotchTab.Settings;
        set { if (value) ActiveTab = NotchTab.Settings; }
    }

    public bool HasShelfFiles => ShelfFiles.Count > 0;

    public string ShelfSummary => ShelfFiles.Count == 0
        ? "No files held"
        : ShelfFiles.Count == 1 ? "1 file held" : ShelfFiles.Count + " files held";

    public bool HasClipboardItems => ClipboardItems.Count > 0;

    public string ClipboardSummary => ClipboardHistoryEnabled
        ? (ClipboardItems.Count == 0 ? "Waiting for a copy" : ClipboardItems.Count + " of 10 kept")
        : "Tracking paused";

    public string VolumeText => ((int)Math.Round(Volume)) + "%";

    public bool IsVolumeAvailable => AudioService.IsAvailable;

    // ---- Appearance option bindings --------------------------------------

    public bool IsNotchShape
    {
        get => _settingsService.Current.NotchShape == NotchShapes.Notch;
        set
        {
            if (value)
            {
                SetShape(NotchShapes.Notch);
            }
        }
    }

    public bool IsIslandShape
    {
        get => _settingsService.Current.NotchShape == NotchShapes.Island;
        set
        {
            if (value)
            {
                SetShape(NotchShapes.Island);
            }
        }
    }

    public bool IsCompactSize
    {
        get => _settingsService.Current.NotchSize == NotchSizes.Compact;
        set
        {
            if (value)
            {
                SetSize(NotchSizes.Compact);
            }
        }
    }

    public bool IsNormalSize
    {
        get => _settingsService.Current.NotchSize == NotchSizes.Normal;
        set
        {
            if (value)
            {
                SetSize(NotchSizes.Normal);
            }
        }
    }

    public bool IsWideSize
    {
        get => _settingsService.Current.NotchSize == NotchSizes.Wide;
        set
        {
            if (value)
            {
                SetSize(NotchSizes.Wide);
            }
        }
    }

    public bool IsThemeCyber
    {
        get => _settingsService.Current.AccentTheme == AccentThemes.Cyber;
        set
        {
            if (value)
            {
                SetTheme(AccentThemes.Cyber);
            }
        }
    }

    public bool IsThemeAmber
    {
        get => _settingsService.Current.AccentTheme == AccentThemes.Amber;
        set
        {
            if (value)
            {
                SetTheme(AccentThemes.Amber);
            }
        }
    }

    public bool IsThemeDeepSeek
    {
        get => _settingsService.Current.AccentTheme == AccentThemes.DeepSeek;
        set
        {
            if (value)
            {
                SetTheme(AccentThemes.DeepSeek);
            }
        }
    }

    public bool IsThemeEmerald
    {
        get => _settingsService.Current.AccentTheme == AccentThemes.Emerald;
        set
        {
            if (value)
            {
                SetTheme(AccentThemes.Emerald);
            }
        }
    }

    public bool IsThemeStealth
    {
        get => _settingsService.Current.AccentTheme == AccentThemes.Stealth;
        set
        {
            if (value)
            {
                SetTheme(AccentThemes.Stealth);
            }
        }
    }

    public bool IsCalmPersonality
    {
        get => MascotPersonality == MascotPersonalities.Calm;
        set
        {
            if (value)
            {
                SetPersonality(MascotPersonalities.Calm);
            }
        }
    }

    public bool IsPlayfulPersonality
    {
        get => MascotPersonality == MascotPersonalities.Playful;
        set
        {
            if (value)
            {
                SetPersonality(MascotPersonalities.Playful);
            }
        }
    }

    public bool IsChattyPersonality
    {
        get => MascotPersonality == MascotPersonalities.Chatty;
        set
        {
            if (value)
            {
                SetPersonality(MascotPersonalities.Chatty);
            }
        }
    }

    // ---- Selection capture ------------------------------------------------

    /// <summary>Copies the current selection into <see cref="CapturedText"/> and returns it.</summary>
    public async Task<string> CaptureSelectionAsync()
    {
        try
        {
            var captured = await _textCaptureService.CaptureSelectedTextAsync();
            CapturedText = (captured ?? string.Empty).Trim();
            StatusMessage = string.IsNullOrWhiteSpace(CapturedText)
                ? "No selection found — type a prompt instead."
                : "Selection captured";
        }
        catch (Exception ex)
        {
            CapturedText = string.Empty;
            StatusMessage = "Capture failed: " + ex.Message;
        }

        return CapturedText;
    }

    // ---- Media ------------------------------------------------------------

    private void OnMediaChanged(object? sender, MediaSnapshot snapshot)
    {
        var dispatcher = Application.Current?.Dispatcher;
        if (dispatcher is not null && !dispatcher.CheckAccess())
        {
            dispatcher.BeginInvoke(new Action(() => OnMediaChanged(sender, snapshot)));
            return;
        }

        var hasTitle = snapshot.HasSession && !string.IsNullOrWhiteSpace(snapshot.Title);

        IsMediaAvailable = hasTitle;
        IsMediaPlaying = snapshot.IsPlaying;
        PlayPauseGlyph = snapshot.IsPlaying ? "\uE769" : "\uE768";

        if (hasTitle)
        {
            var artist = string.IsNullOrWhiteSpace(snapshot.Artist)
                ? (snapshot.IsPlaying ? "Playing" : "Paused")
                : snapshot.Artist;

            TrackTitle = snapshot.Title;
            TrackArtist = artist;
            MediaSource = string.IsNullOrWhiteSpace(snapshot.SourceName) ? "Windows media" : snapshot.SourceName;
            IdleText = snapshot.Title;
            IdleSubText = artist;
        }
        else
        {
            TrackTitle = "Nothing playing";
            TrackArtist = "Start something in Mochy Desktop Music, Spotify, Chrome or Groove";
            MediaSource = "Windows media";
            IdleText = "Ready";
            IdleSubText = "Tap Neo · drop a file";
        }

    }

    [RelayCommand]
    private async Task TogglePlayPauseAsync() => await _mediaService.TogglePlayPauseAsync();

    [RelayCommand]
    private async Task NextAsync() => await _mediaService.SkipNextAsync();

    [RelayCommand]
    private async Task PreviousAsync() => await _mediaService.SkipPreviousAsync();

    partial void OnVolumeChanged(double value)
    {
        OnPropertyChanged(nameof(VolumeText));

        if (_suppressVolume)
        {
            return;
        }

        AudioService.SetVolume((int)Math.Round(value));
        IsMuted = (int)Math.Round(value) == 0;
    }

    [RelayCommand]
    private void ToggleMute()
    {
        if (!AudioService.IsAvailable)
        {
            StatusMessage = "System audio is unavailable.";
            return;
        }

        IsMuted = !IsMuted;
        AudioService.SetMute(IsMuted);
        StatusMessage = IsMuted ? "System audio muted" : "System audio unmuted";
    }

    [RelayCommand]
    private void CaptureScreenshot()
    {
        try
        {
            var path = ScreenCaptureService.CapturePrimaryScreen();
            AddFiles(new[] { path });
            StatusMessage = "Screenshot captured — it is on the File Shelf.";
        }
        catch (Exception ex)
        {
            StatusMessage = "Screenshot failed: " + ex.Message;
        }
    }

    // ---- File shelf -------------------------------------------------------

    public void SetDraggingFiles(bool dragging)
    {
        IsDraggingFiles = dragging;
    }

    public void AddFiles(IEnumerable<string> paths)
    {
        var added = 0;

        foreach (var path in paths)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(path) || !File.Exists(path))
                {
                    continue;
                }

                if (ShelfFiles.Any(file => string.Equals(file.Path, path, StringComparison.OrdinalIgnoreCase)))
                {
                    continue;
                }

                ShelfFiles.Add(new ShelfFile(path));
                added++;
            }
            catch (Exception ex)
            {
                StatusMessage = "Could not add " + Path.GetFileName(path) + ": " + ex.Message;
            }
        }

        IsDraggingFiles = false;
        RefreshShelfState();

        if (added > 0)
        {
            ActiveTab = NotchTab.Shelf;
            StatusMessage = added == 1
                ? "File added to the shelf"
                : added + " files added to the shelf";
        }
    }

    [RelayCommand]
    private void RemoveFile(ShelfFile? file)
    {
        if (file is null)
        {
            return;
        }

        ShelfFiles.Remove(file);
        RefreshShelfState();
        StatusMessage = "Removed " + file.Name;
    }

    [RelayCommand]
    private void ClearFiles()
    {
        if (ShelfFiles.Count == 0)
        {
            return;
        }

        ShelfFiles.Clear();
        RefreshShelfState();
        StatusMessage = "File shelf cleared";
    }

    [RelayCommand]
    private void AskAboutFile(ShelfFile? file)
    {
        if (file is null)
        {
            return;
        }

        var text = file.TryReadText();

        if (text is null)
        {
            StatusMessage = file.Name + " is not a readable text or code file.";
            return;
        }

        Prompt = string.Empty;
        ActiveTab = NotchTab.Ai;
        _ = RunAiAsync(
            "Answer questions about, or summarize, the following file. Refer to it by name: " + file.Name,
            "File: " + file.Name + "\n\n" + text);
    }

    private void RefreshShelfState()
    {
        OnPropertyChanged(nameof(HasShelfFiles));
        OnPropertyChanged(nameof(ShelfSummary));
    }

    // ---- Clipboard history ------------------------------------------------

    private void OnClipboardHistoryChanged(object? sender, EventArgs e)
    {
        var dispatcher = Application.Current?.Dispatcher;
        if (dispatcher is not null && !dispatcher.CheckAccess())
        {
            dispatcher.BeginInvoke(new Action(() => OnClipboardHistoryChanged(sender, e)));
            return;
        }

        ClipboardItems.Clear();

        foreach (var item in _clipboardService.Items)
        {
            ClipboardItems.Add(item);
        }

        OnPropertyChanged(nameof(HasClipboardItems));
        OnPropertyChanged(nameof(ClipboardSummary));
    }

    [RelayCommand]
    private void CopyClipboardEntry(ClipboardEntry? entry)
    {
        if (entry is null)
        {
            return;
        }

        StatusMessage = TrySetClipboard(entry.Text) ? "Copied to clipboard" : "Clipboard is busy — try again.";
    }

    [RelayCommand]
    private void AskClipboardEntry(ClipboardEntry? entry)
    {
        if (entry is null)
        {
            return;
        }

        CapturedText = entry.Text;
        ActiveTab = NotchTab.Ai;
        _ = RunAiAsync(
            "Explain, summarize or improve the following copied text as appropriate.",
            entry.Text);
    }

    [RelayCommand]
    private void RemoveClipboardEntry(ClipboardEntry? entry)
    {
        if (entry is null)
        {
            return;
        }

        _clipboardService.Forget(entry);
    }

    [RelayCommand]
    private void ClearClipboardHistory()
    {
        _clipboardService.Clear();
        StatusMessage = "Clipboard history cleared";
    }

    partial void OnClipboardHistoryEnabledChanged(bool value)
    {
        OnPropertyChanged(nameof(ClipboardSummary));

        if (_initializing)
        {
            return;
        }

        _settingsService.Current.ClipboardHistoryEnabled = value;

        if (value)
        {
            _clipboardService.Start();
            StatusMessage = "Clipboard tracking resumed";
        }
        else
        {
            _clipboardService.Stop();
            StatusMessage = "Clipboard tracking paused";
        }

        Persist();
    }

    // ---- Profiles ---------------------------------------------------------

    private void LoadProfiles()
    {
        Profiles.Clear();

        foreach (var profile in _settingsService.Current.Profiles)
        {
            Profiles.Add(new AiProfileItem(profile, OnProfileEdited, ActivateProfile, RemoveProfile));
        }

        var active = Profiles.FirstOrDefault(item => item.Id == _settingsService.Current.ActiveProfileId)
                     ?? Profiles.FirstOrDefault();

        if (active is not null)
        {
            foreach (var item in Profiles)
            {
                item.IsActive = ReferenceEquals(item, active);
            }
        }

        ActiveProfileItem = active;
        SelectedProfile = active;
    }

    private void OnProfileEdited(AiProfileItem item)
    {
        Persist();

        if (ReferenceEquals(item, ActiveProfileItem))
        {
            RefreshProviderVisuals();
        }
    }

    [RelayCommand]
    private void ActivateProfile(AiProfileItem? item)
    {
        if (item is null)
        {
            return;
        }

        _settingsService.Current.ActiveProfileId = item.Id;

        foreach (var profile in Profiles)
        {
            profile.IsActive = ReferenceEquals(profile, item);
        }

        ActiveProfileItem = item;
        SelectedProfile = item;
        IsProviderMenuOpen = false;
        Persist();

        StatusMessage = "Using " + item.Name;
        RefreshProviderVisuals();
    }

    [RelayCommand]
    private void AddProfile(string? presetKey)
    {
        var profile = AiProfile.CreatePreset(presetKey ?? "custom");
        _settingsService.Current.Profiles.Add(profile);

        var item = new AiProfileItem(profile, OnProfileEdited, ActivateProfile, RemoveProfile);
        Profiles.Add(item);

        ActivateProfile(item);
        SelectedProfile = item;
        StatusMessage = profile.Name + " profile added — add its API key.";
    }

    [RelayCommand]
    private void RemoveProfile(AiProfileItem? item)
    {
        if (item is null)
        {
            return;
        }

        if (Profiles.Count <= 1)
        {
            StatusMessage = "Keep at least one AI profile.";
            return;
        }

        Profiles.Remove(item);
        _settingsService.Current.Profiles.RemoveAll(profile => profile.Id == item.Id);

        if (ReferenceEquals(item, ActiveProfileItem))
        {
            var next = Profiles.FirstOrDefault();
            if (next is not null)
            {
                ActivateProfile(next);
            }
        }
        else if (ReferenceEquals(item, SelectedProfile))
        {
            SelectedProfile = ActiveProfileItem;
        }

        Persist();
        StatusMessage = item.Name + " removed";
    }

    private void LoadProfileIntoEditor()
    {
        OnPropertyChanged(nameof(ActiveProviderName));
        OnPropertyChanged(nameof(ActiveProviderDetail));
        OnPropertyChanged(nameof(ProviderStatusBrush));
        OnPropertyChanged(nameof(HasApiKey));
    }

    private void RefreshProviderVisuals() => LoadProfileIntoEditor();

    partial void OnSelectedProfileChanged(AiProfileItem? value)
    {
        // The settings editor binds to SelectedProfile directly.
    }

    partial void OnActiveProfileItemChanged(AiProfileItem? value) => RefreshProviderVisuals();

    // ---- Appearance -------------------------------------------------------

    private void SetShape(string shape)
    {
        _settingsService.Current.NotchShape = shape;
        Persist();
        RefreshShellVisuals();
        NotifyShapeOptions();
        StatusMessage = shape == NotchShapes.Notch ? "Notch shape applied" : "Floating island applied";
    }

    private void SetSize(string size)
    {
        _settingsService.Current.NotchSize = size;
        Persist();
        RefreshShellVisuals();
        NotifySizeOptions();
    }

    private void SetTheme(string theme)
    {
        _settingsService.Current.AccentTheme = theme;
        Persist();
        RefreshShellVisuals();
        NotifyThemeOptions();
        StatusMessage = "Accent glow updated";
    }

    private void SetPersonality(string personality)
    {
        MascotPersonality = personality;
        NotifyPersonalityOptions();
    }

    partial void OnBackgroundOpacityChanged(double value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.BackgroundOpacity = Math.Clamp(value, 0.35, 1.0);
        Persist();
        RefreshShellVisuals();
    }

    partial void OnMascotEnabledChanged(bool value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.MascotEnabled = value;
        Persist();
        StatusMessage = value ? "Neo is back" : "Mascot hidden";
    }

    partial void OnGlassModeChanged(string value)
    {
        IsPureOled = value == GlassModes.PureOled;
        OnPropertyChanged(nameof(SelectedTheme));

        if (_initializing)
        {
            return;
        }

        _settingsService.Current.GlassMode = value;
        Persist();
        RefreshShellVisuals();
        StatusMessage = value switch
        {
            GlassModes.Light => "Light quartz glass",
            GlassModes.PureOled => "Pure OLED — no glass",
            GlassModes.CleanLiquid => "Clean Liquid Glass",
            _ => "Dark smoked glass"
        };
    }

    partial void OnLiquidPresetChanged(string value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.LiquidPreset = value;
        Persist();
        StatusMessage = value switch
        {
            LiquidPresets.Prism => "Prism Lens — chromatic rim",
            LiquidPresets.Velvet => "Velvet Crystal — satin frost",
            _ => "Hydro Drop — clear water lens"
        };
    }

    partial void OnFoleyEnabledChanged(bool value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.FoleyEnabled = value;
        Persist();
    }

    partial void OnMascotPersonalityChanged(string value)
    {
        if (!_initializing)
        {
            _settingsService.Current.MascotPersonality = value;
            Persist();
        }

        NotifyPersonalityOptions();
    }

    private void NotifyShapeOptions()
    {
        OnPropertyChanged(nameof(IsNotchShape));
        OnPropertyChanged(nameof(IsIslandShape));
    }

    private void NotifySizeOptions()
    {
        OnPropertyChanged(nameof(IsCompactSize));
        OnPropertyChanged(nameof(IsNormalSize));
        OnPropertyChanged(nameof(IsWideSize));
    }

    private void NotifyThemeOptions()
    {
        OnPropertyChanged(nameof(IsThemeCyber));
        OnPropertyChanged(nameof(IsThemeAmber));
        OnPropertyChanged(nameof(IsThemeDeepSeek));
        OnPropertyChanged(nameof(IsThemeEmerald));
        OnPropertyChanged(nameof(IsThemeStealth));
    }

    private void NotifyPersonalityOptions()
    {
        OnPropertyChanged(nameof(IsCalmPersonality));
        OnPropertyChanged(nameof(IsPlayfulPersonality));
        OnPropertyChanged(nameof(IsChattyPersonality));
    }

    private void RefreshShellVisuals()
    {
        var settings = _settingsService.Current;
        var color = AccentColor(settings.AccentTheme);

        AccentBrush = Frozen(color);

        var soft = new SolidColorBrush(Color.FromArgb(0x66, color.R, color.G, color.B));
        soft.Freeze();

        if (Application.Current is { } application)
        {
            application.Resources["AccentBrush"] = AccentBrush;
            application.Resources["AccentBorderSoft"] = soft;
        }

        if (settings.GlassMode == GlassModes.PureOled)
        {
            // Flat OLED: no translucency, no specular pass, just hairline definition.
            ShellBackgroundBrush = Frozen(Color.FromRgb(0x00, 0x00, 0x00));
            ShellBorderBrush = Frozen(Color.FromRgb(0x18, 0x18, 0x1B));
        }
        else
        {
            var opacity = (byte)Math.Round(Math.Clamp(settings.BackgroundOpacity, 0.35, 1.0) * 255);
            ShellBackgroundBrush = Frozen(Color.FromArgb(opacity, 0x10, 0x12, 0x16));
            ShellBorderBrush = Frozen(Color.FromArgb(0x40, color.R, color.G, color.B));
        }

        var notch = settings.NotchShape == NotchShapes.Notch;
        IsNotchAttached = notch;
        ShellCornerRadius = notch ? new CornerRadius(0, 0, 22, 22) : new CornerRadius(26);

        (IdleWidth, IdleHeight) = settings.NotchSize switch
        {
            NotchSizes.Compact => (274.0, 44.0),
            NotchSizes.Wide => (392.0, 56.0),
            _ => (312.0, 50.0)
        };

        OnPropertyChanged(nameof(ProviderStatusBrush));
    }

    private static Color AccentColor(string theme) => theme switch
    {
        AccentThemes.Amber => Color.FromRgb(0xF2, 0xA6, 0x5A),
        AccentThemes.DeepSeek => Color.FromRgb(0x5B, 0x7C, 0xFA),
        AccentThemes.Emerald => Color.FromRgb(0x3D, 0xDC, 0x97),
        AccentThemes.Stealth => Color.FromRgb(0xC9, 0xCE, 0xD8),
        _ => Color.FromRgb(0x5B, 0xE7, 0xFF)
    };

    private static SolidColorBrush Frozen(Color color)
    {
        var brush = new SolidColorBrush(color);
        brush.Freeze();
        return brush;
    }

    // ---- Tabs -------------------------------------------------------------

    [RelayCommand]
    private void SelectTab(string? tab)
    {
        if (Enum.TryParse<NotchTab>(tab, ignoreCase: true, out var parsed))
        {
            ActiveTab = parsed;
        }
    }

    [RelayCommand]
    private void OpenSettings() => ActiveTab = NotchTab.Settings;

    [RelayCommand]
    private void OpenShelf() => ActiveTab = NotchTab.Shelf;

    [RelayCommand]
    private void OpenClipboard() => ActiveTab = NotchTab.Clipboard;

    partial void OnActiveTabChanged(NotchTab value)
    {
        OnPropertyChanged(nameof(IsAiTab));
        OnPropertyChanged(nameof(IsShelfTab));
        OnPropertyChanged(nameof(IsClipboardTab));
        OnPropertyChanged(nameof(IsMediaTab));
        OnPropertyChanged(nameof(IsSettingsTab));
        IsProviderMenuOpen = false;
    }

    partial void OnIsProviderMenuOpenChanged(bool value)
    {
        // The Popup binds to this flag.
    }

    // ---- AI streaming -----------------------------------------------------

    [RelayCommand]
    private Task SummarizeAsync() =>
        RunAiAsync("Summarize the following text in three to five concise bullet points.");

    [RelayCommand]
    private Task TranslateAsync() =>
        RunAiAsync("Translate the following text into English. If it is already English, translate it into Spanish. Return only the translation.");

    [RelayCommand]
    private Task ExplainCodeAsync() =>
        RunAiAsync("Explain what the following code does in a few short paragraphs, then list any obvious bugs or risks.");

    [RelayCommand]
    private Task AskAsync() =>
        RunAiAsync("Answer the user's request using the selected text as context when it is relevant.");

    /// <summary>
    /// Continues a stored conversation: the system prompt, the saved turns, then the new prompt.
    /// Used by the web chat workspace so multi-turn chats keep their context.
    /// </summary>
    public Task AskInConversationAsync(
        string prompt,
        IReadOnlyList<AiMessage>? history,
        string? context = null)
    {
        if (!string.IsNullOrWhiteSpace(context))
        {
            CapturedText = context;
        }

        Prompt = prompt ?? string.Empty;
        return RunAiAsync(
            "Answer the user's request using the selected text as context when it is relevant.",
            null,
            history);
    }

    [RelayCommand]
    private void StopStreaming()
    {
        if (!IsStreaming)
        {
            return;
        }

        _streamCancellation?.Cancel();
        StatusMessage = "Stopped";
    }

    private async Task RunAiAsync(
        string instruction,
        string? contextOverride = null,
        IReadOnlyList<AiMessage>? history = null)
    {
        if (IsStreaming || _disposed)
        {
            return;
        }

        var profile = ActiveProfileItem?.Profile;

        if (profile is null)
        {
            ActiveTab = NotchTab.Settings;
            StatusMessage = "Add an AI profile in Settings first.";
            return;
        }

        if (!profile.IsConfigured)
        {
            ActiveTab = NotchTab.Settings;
            StatusMessage = "Add an API key for " + profile.Name + " to start.";
            return;
        }

        var selected = (contextOverride ?? CapturedText ?? string.Empty).Trim();
        var customPrompt = Prompt?.Trim() ?? string.Empty;

        if (string.IsNullOrEmpty(customPrompt) && string.IsNullOrEmpty(selected))
        {
            StatusMessage = "Select some text first, or type a prompt.";
            return;
        }

        var userContent = string.IsNullOrEmpty(customPrompt)
            ? instruction + "\n\n---\n" + selected
            : string.IsNullOrEmpty(selected)
                ? (contextOverride is null ? customPrompt : customPrompt + "\n\n---\n" + selected)
                : customPrompt + "\n\n---\n" + selected;

        Response = string.Empty;
        IsStreaming = true;
        StatusMessage = "Thinking with " + profile.Name + "…";

        _streamCancellation?.Dispose();
        _streamCancellation = new CancellationTokenSource();
        var token = _streamCancellation.Token;

        var messages = new List<AiMessage> { AiMessage.System(SystemPrompt) };

        if (history is { Count: > 0 })
        {
            messages.AddRange(history);
        }

        messages.Add(AiMessage.User(userContent));

        try
        {
            await foreach (var chunk in _aiService.StreamChatAsync(profile, messages, token).ConfigureAwait(true))
            {
                Response += chunk;
            }

            StatusMessage = string.IsNullOrWhiteSpace(Response) ? "The model returned an empty response." : "Done";
        }
        catch (OperationCanceledException)
        {
            StatusMessage = "Cancelled";
        }
        catch (AiServiceException ex)
        {
            StatusMessage = ex.Message;
        }
        catch (Exception ex)
        {
            StatusMessage = "AI request failed: " + ex.Message;
        }
        finally
        {
            IsStreaming = false;

            if (contextOverride is null && !string.IsNullOrEmpty(customPrompt))
            {
                Prompt = string.Empty;
            }
        }
    }

    partial void OnIsStreamingChanged(bool value)
    {
        OnPropertyChanged(nameof(ActiveProviderDetail));
        OnPropertyChanged(nameof(ProviderStatusBrush));
    }

    [RelayCommand]
    private void Copy()
    {
        if (string.IsNullOrWhiteSpace(Response))
        {
            StatusMessage = "Nothing to copy yet.";
            return;
        }

        StatusMessage = TrySetClipboard(Response) ? "Copied to clipboard" : "Clipboard is busy — try again.";
    }

    private static bool TrySetClipboard(string text)
    {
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

    [RelayCommand]
    private void Clear()
    {
        Response = string.Empty;
        CapturedText = string.Empty;
        Prompt = string.Empty;
        StatusMessage = "Cleared";
    }

    [RelayCommand]
    private void ClearSelection()
    {
        CapturedText = string.Empty;
        StatusMessage = "Selection cleared";
    }

    [RelayCommand]
    private void SaveSettings()
    {
        Persist();
        StatusMessage = "Settings saved";
    }

    private void Persist()
    {
        try
        {
            _settingsService.Save();
        }
        catch (Exception ex)
        {
            StatusMessage = "Could not save settings: " + ex.Message;
        }
    }

    // ---- Updates ----------------------------------------------------------

    /// <summary>Runs the silent update check started once at application launch.</summary>
    public async Task RunStartupUpdateCheckAsync()
    {
        if (_disposed || !_settingsService.Current.CheckForUpdatesOnStartup)
        {
            return;
        }

        await CheckForUpdatesCoreAsync().ConfigureAwait(true);
    }

    [RelayCommand]
    private Task CheckForUpdatesAsync() => CheckForUpdatesCoreAsync();

    private async Task CheckForUpdatesCoreAsync()
    {
        if (IsUpdateBusy || _disposed)
        {
            return;
        }

        IsCheckingForUpdates = true;
        UpdateStatus = "Checking…";

        _updateCancellation?.Dispose();
        _updateCancellation = new CancellationTokenSource();
        var token = _updateCancellation.Token;

        try
        {
            var result = await _updateService.CheckForUpdatesAsync(token).ConfigureAwait(true);
            ApplyUpdateResult(result);
        }
        catch (OperationCanceledException)
        {
            UpdateStatus = "Update check cancelled.";
        }
        catch (Exception ex)
        {
            UpdateStatus = "Update check failed: " + ex.Message;
        }
        finally
        {
            IsCheckingForUpdates = false;
        }
    }

    private void ApplyUpdateResult(UpdateCheckResult result)
    {
        switch (result.Status)
        {
            case UpdateCheckStatus.UpdateAvailable when result.Update is not null:
                _latestUpdate = result.Update;
                IsUpdateAvailable = true;
                UpdateVersionText = result.Update.TagName;
                UpdateStatus = "Update available — Install";
                IsUpdateBannerVisible = true;
                StatusMessage = "Update available: " + result.Update.TagName;
                break;

            case UpdateCheckStatus.UpToDate:
                _latestUpdate = null;
                IsUpdateAvailable = false;
                UpdateStatus = "You're up to date!";
                break;

            default:
                UpdateStatus = result.Message;
                break;
        }
    }

    [RelayCommand]
    private async Task InstallUpdateAsync()
    {
        if (IsDownloadingUpdate || _disposed)
        {
            return;
        }

        if (_latestUpdate is null)
        {
            await CheckForUpdatesCoreAsync().ConfigureAwait(true);
        }

        if (_latestUpdate is null)
        {
            return;
        }

        var update = _latestUpdate;
        IsDownloadingUpdate = true;
        UpdateStatus = "Downloading update…";

        _updateCancellation?.Dispose();
        _updateCancellation = new CancellationTokenSource();
        var token = _updateCancellation.Token;

        try
        {
            var progress = new Progress<double>(fraction =>
                UpdateStatus = "Downloading update… " + fraction.ToString("P0"));

            var path = await _updateService.DownloadUpdateAsync(update, progress, token).ConfigureAwait(true);

            UpdateStatus = "Installing — AuraBar will restart.";
            _updateService.LaunchInstaller(path);

            await Task.Delay(300).ConfigureAwait(true);
            Application.Current?.Shutdown();
        }
        catch (OperationCanceledException)
        {
            UpdateStatus = "Update cancelled.";
        }
        catch (Exception ex)
        {
            UpdateStatus = "Update failed: " + ex.Message;
        }
        finally
        {
            IsDownloadingUpdate = false;
        }
    }

    [RelayCommand]
    private void DismissUpdate()
    {
        IsUpdateBannerVisible = false;
        UpdateStatus = "Update postponed";
        StatusMessage = "Ready";
    }

    [RelayCommand]
    private void Exit()
    {
        Application.Current?.Shutdown();
    }

    partial void OnUpdateVersionTextChanged(string value) => OnPropertyChanged(nameof(UpdateBannerTitle));

    partial void OnIsCheckingForUpdatesChanged(bool value) => OnPropertyChanged(nameof(IsUpdateBusy));

    partial void OnIsDownloadingUpdateChanged(bool value) => OnPropertyChanged(nameof(IsUpdateBusy));

    partial void OnCheckForUpdatesOnStartupChanged(bool value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.CheckForUpdatesOnStartup = value;
        Persist();
    }

    // ---- Behaviour, theme and keybinds ------------------------------------

    /// <summary>"glass" (smoked), "light" or "pureoled"; bound by the Settings window.</summary>
    public string SelectedTheme
    {
        get => GlassMode;
        set
        {
            if (string.Equals(GlassMode, value, StringComparison.Ordinal) || string.IsNullOrWhiteSpace(value))
            {
                return;
            }

            GlassMode = value;
            IsPureOled = value == GlassModes.PureOled;
            OnPropertyChanged();
        }
    }

    public string ToggleChatHotkey
    {
        get => _settingsService.Current.Keybinds.ToggleChat;
        set => ApplyKeybind(HotkeyActions.ToggleChat, value);
    }

    public string CaptureSelectionHotkey
    {
        get => _settingsService.Current.Keybinds.CaptureSelection;
        set => ApplyKeybind(HotkeyActions.CaptureSelection, value);
    }

    public string ToggleVoiceHotkey
    {
        get => _settingsService.Current.Keybinds.ToggleVoice;
        set => ApplyKeybind(HotkeyActions.ToggleVoice, value);
    }

    public string ToggleNotchHotkey
    {
        get => _settingsService.Current.Keybinds.ToggleNotch;
        set => ApplyKeybind(HotkeyActions.ToggleNotch, value);
    }

    /// <summary>Validates, stores and publishes a rebind. Invalid gestures are rejected.</summary>
    public bool ApplyKeybind(string action, string? gesture)
    {
        if (!HotkeyGesture.TryParse(gesture, out var parsed))
        {
            StatusMessage = "That shortcut needs a modifier and a key, for example Ctrl+Alt+K.";
            return false;
        }

        _settingsService.Current.Keybinds.Set(action, parsed.Display);
        Persist();
        NotifyKeybinds();
        HotkeysChanged?.Invoke(this, EventArgs.Empty);
        StatusMessage = "Shortcut saved: " + parsed.Display;
        return true;
    }

    private void NotifyKeybinds()
    {
        OnPropertyChanged(nameof(ToggleChatHotkey));
        OnPropertyChanged(nameof(CaptureSelectionHotkey));
        OnPropertyChanged(nameof(ToggleVoiceHotkey));
        OnPropertyChanged(nameof(ToggleNotchHotkey));
    }

    [RelayCommand]
    private void ToggleVoice()
    {
        if (!VoiceControlEnabled)
        {
            VoiceControlEnabled = true;
        }

        _pcControlService.ToggleListening();
        IsVoiceListening = _pcControlService.IsListening;
        StatusMessage = IsVoiceListening ? "Voice control listening" : "Voice control stopped";
    }

    /// <summary>Parses and runs a typed or dictated PC command, animating Neo first.</summary>
    public async Task RunPcCommandAsync(string text)
    {
        var plan = _pcControlService.Parse(text);

        PcStatus = plan.Label;

        if (plan.Kind == PcCommandKind.Unknown)
        {
            StatusMessage = plan.Label;
            return;
        }

        PcActionStarted?.Invoke(this, plan);

        var result = await _pcControlService.ExecuteAsync(plan).ConfigureAwait(true);
        PcStatus = result.Message;
        StatusMessage = result.Message;
    }

    private void OnVoiceStatusChanged(object? sender, string message)
    {
        var dispatcher = Application.Current?.Dispatcher;
        if (dispatcher is not null && !dispatcher.CheckAccess())
        {
            dispatcher.BeginInvoke(new Action(() => OnVoiceStatusChanged(sender, message)));
            return;
        }

        VoiceStatus = message;
        IsVoiceListening = _pcControlService.IsListening;
        StatusMessage = message;
    }

    private void OnPhraseRecognized(object? sender, string phrase)
    {
        var dispatcher = Application.Current?.Dispatcher;
        if (dispatcher is not null && !dispatcher.CheckAccess())
        {
            dispatcher.BeginInvoke(new Action(() => OnPhraseRecognized(sender, phrase)));
            return;
        }

        Prompt = phrase;
        _ = RunPcCommandAsync(phrase);
    }

    partial void OnAutoHoverExpandChanged(bool value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.AutoHoverExpand = value;
        Persist();
    }

    partial void OnAutoCollapseSecondsChanged(int value)
    {
        if (_initializing)
        {
            return;
        }

        var clamped = Math.Clamp(value, AppSettings.MinAutoCollapseSeconds, AppSettings.MaxAutoCollapseSeconds);

        if (clamped != value)
        {
            AutoCollapseSeconds = clamped;
            return;
        }

        _settingsService.Current.AutoCollapseSeconds = clamped;
        Persist();
    }

    partial void OnVoiceControlEnabledChanged(bool value)
    {
        if (_initializing)
        {
            return;
        }

        _settingsService.Current.VoiceControlEnabled = value;

        if (!value && _pcControlService.IsListening)
        {
            _pcControlService.StopListening();
        }

        Persist();
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;

        _streamCancellation?.Cancel();
        _streamCancellation?.Dispose();
        _streamCancellation = null;

        _updateCancellation?.Cancel();
        _updateCancellation?.Dispose();
        _updateCancellation = null;

        _mediaService.MediaChanged -= OnMediaChanged;
        _clipboardService.HistoryChanged -= OnClipboardHistoryChanged;
        _pcControlService.VoiceStatusChanged -= OnVoiceStatusChanged;
        _pcControlService.PhraseRecognized -= OnPhraseRecognized;
        _pcControlService.StopListening();
    }
}
