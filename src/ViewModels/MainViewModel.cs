using System;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using AuraBar.Core;
using AuraBar.Models;
using AuraBar.Services;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AuraBar.ViewModels;

/// <summary>
/// State and commands for the floating bar: media controls, text capture, quick AI actions,
/// streaming responses, settings and the GitHub release updater.
/// </summary>
public partial class MainViewModel : ObservableObject, IDisposable
{
    private const string SystemPrompt =
        "You are AuraBar, a concise assistant living in a tiny floating bar on Windows. " +
        "Answer in plain text with short paragraphs or tight bullet points. " +
        "Never repeat the user's instructions back to them.";

    private readonly SettingsService _settingsService;
    private readonly AiService _aiService;
    private readonly MediaService _mediaService;
    private readonly TextCaptureService _textCaptureService;
    private readonly UpdateService _updateService;

    private CancellationTokenSource? _streamCancellation;
    private CancellationTokenSource? _updateCancellation;
    private UpdateInfo? _latestUpdate;
    private bool _initializingSettings = true;
    private bool _disposed;

    [ObservableProperty]
    private string _idleText = "AuraBar";

    [ObservableProperty]
    private string _idleSubText = "Alt + Space";

    [ObservableProperty]
    private string _trackTitle = string.Empty;

    [ObservableProperty]
    private string _trackArtist = string.Empty;

    [ObservableProperty]
    private string _playPauseGlyph = "\uE768";

    [ObservableProperty]
    private bool _isMediaAvailable;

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
    private bool _isSettingsOpen;

    [ObservableProperty]
    private string _apiKey = string.Empty;

    [ObservableProperty]
    private string _baseUrl = string.Empty;

    [ObservableProperty]
    private string _model = string.Empty;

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

    public MainViewModel(
        SettingsService settingsService,
        AiService aiService,
        MediaService mediaService,
        TextCaptureService textCaptureService,
        UpdateService updateService)
    {
        _settingsService = settingsService;
        _aiService = aiService;
        _mediaService = mediaService;
        _textCaptureService = textCaptureService;
        _updateService = updateService;

        var settings = settingsService.Current;
        ApiKey = settings.ApiKey;
        BaseUrl = settings.BaseUrl;
        Model = settings.Model;
        CheckForUpdatesOnStartup = settings.CheckForUpdatesOnStartup;
        _initializingSettings = false;

        _mediaService.MediaChanged += OnMediaChanged;

        if (_mediaService.Current.HasSession)
        {
            OnMediaChanged(this, _mediaService.Current);
        }
    }

    public bool HasApiKey => !string.IsNullOrWhiteSpace(_settingsService.Current.ApiKey);

    public string AppVersionText => "v" + UpdateService.CurrentVersionText;

    public string UpdateBannerTitle => $"New version {UpdateVersionText} is available!";

    public string UpdateBannerMessage =>
        $"You're on {AppVersionText}. AuraBar downloads the new build, replaces itself and restarts.";

    public bool IsUpdateBusy => IsCheckingForUpdates || IsDownloadingUpdate;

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
        PlayPauseGlyph = snapshot.IsPlaying ? "\uE769" : "\uE768";

        if (hasTitle)
        {
            var artist = string.IsNullOrWhiteSpace(snapshot.Artist)
                ? (snapshot.IsPlaying ? "Playing" : "Paused")
                : snapshot.Artist;

            TrackTitle = snapshot.Title;
            TrackArtist = artist;
            IdleText = snapshot.Title;
            IdleSubText = artist;
        }
        else
        {
            TrackTitle = "AuraBar";
            TrackArtist = "No active media session";
            IdleText = "AuraBar";
            IdleSubText = "Alt + Space";
        }
    }

    [RelayCommand]
    private async Task TogglePlayPauseAsync()
    {
        await _mediaService.TogglePlayPauseAsync();
    }

    [RelayCommand]
    private async Task NextAsync()
    {
        await _mediaService.SkipNextAsync();
    }

    [RelayCommand]
    private async Task PreviousAsync()
    {
        await _mediaService.SkipPreviousAsync();
    }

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

    private async Task RunAiAsync(string instruction)
    {
        if (IsStreaming || _disposed)
        {
            return;
        }

        if (!HasApiKey)
        {
            IsSettingsOpen = true;
            StatusMessage = "Add your API key in Settings to start.";
            return;
        }

        var selected = CapturedText?.Trim() ?? string.Empty;
        var customPrompt = Prompt?.Trim() ?? string.Empty;

        if (string.IsNullOrEmpty(customPrompt) && string.IsNullOrEmpty(selected))
        {
            StatusMessage = "Select some text first, or type a prompt.";
            return;
        }

        var userContent = string.IsNullOrEmpty(customPrompt)
            ? instruction + "\n\n---\n" + selected
            : string.IsNullOrEmpty(selected)
                ? customPrompt
                : customPrompt + "\n\n---\n" + selected;

        OnPropertyChanged(nameof(HasApiKey));

        Response = string.Empty;
        IsStreaming = true;
        StatusMessage = "Thinking…";

        _streamCancellation?.Dispose();
        _streamCancellation = new CancellationTokenSource();
        var token = _streamCancellation.Token;

        var messages = new[]
        {
            AiMessage.System(SystemPrompt),
            AiMessage.User(userContent)
        };

        try
        {
            await foreach (var chunk in _aiService.StreamChatAsync(messages, token).ConfigureAwait(true))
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

            if (!string.IsNullOrEmpty(customPrompt))
            {
                Prompt = string.Empty;
            }
        }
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
    private void OpenSettings()
    {
        ApiKey = _settingsService.Current.ApiKey;
        BaseUrl = _settingsService.Current.BaseUrl;
        Model = _settingsService.Current.Model;
        CheckForUpdatesOnStartup = _settingsService.Current.CheckForUpdatesOnStartup;
        IsSettingsOpen = true;
        StatusMessage = "Settings";
    }

    [RelayCommand]
    private void CloseSettings()
    {
        IsSettingsOpen = false;
        StatusMessage = "Ready";
    }

    [RelayCommand]
    private void SaveSettings()
    {
        var settings = _settingsService.Current;
        settings.ApiKey = ApiKey?.Trim() ?? string.Empty;
        settings.BaseUrl = string.IsNullOrWhiteSpace(BaseUrl) ? AppSettings.DefaultBaseUrl : BaseUrl.Trim();
        settings.Model = string.IsNullOrWhiteSpace(Model) ? AppSettings.DefaultModel : Model.Trim();
        settings.CheckForUpdatesOnStartup = CheckForUpdatesOnStartup;

        try
        {
            _settingsService.Save();
            BaseUrl = settings.BaseUrl;
            Model = settings.Model;
            OnPropertyChanged(nameof(HasApiKey));
            StatusMessage = "Settings saved";
        }
        catch (Exception ex)
        {
            StatusMessage = "Could not save settings: " + ex.Message;
        }
    }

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

    partial void OnUpdateVersionTextChanged(string value)
    {
        OnPropertyChanged(nameof(UpdateBannerTitle));
    }

    partial void OnIsCheckingForUpdatesChanged(bool value)
    {
        OnPropertyChanged(nameof(IsUpdateBusy));
    }

    partial void OnIsDownloadingUpdateChanged(bool value)
    {
        OnPropertyChanged(nameof(IsUpdateBusy));
    }

    partial void OnCheckForUpdatesOnStartupChanged(bool value)
    {
        if (_initializingSettings)
        {
            return;
        }

        _settingsService.Current.CheckForUpdatesOnStartup = value;

        try
        {
            _settingsService.Save();
        }
        catch (Exception ex)
        {
            UpdateStatus = "Could not save settings: " + ex.Message;
        }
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
    }
}
