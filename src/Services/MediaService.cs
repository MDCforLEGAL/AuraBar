using System;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Threading;
using AuraBar.Models;
using Windows.Media.Control;

namespace AuraBar.Services;

/// <summary>
/// Tracks the active Windows media session (Mochy Desktop Music, Spotify, browsers, …)
/// through the GlobalSystemMediaTransportControlsSessionManager and exposes transport
/// controls. Mochy is recognised by its AppUserModelId and, when SMTC metadata is late,
/// by its running process and window title so the media pill still works for it.
/// </summary>
public sealed class MediaService : IDisposable
{
    private const string MochyProcessName = "Mochy";
    private const string MochyWindowHint = "Mochy Desktop";
    private const string MochyDisplayName = "Mochy Desktop Music";

    private readonly DispatcherTimer _pollTimer;

    private GlobalSystemMediaTransportControlsSessionManager? _manager;
    private GlobalSystemMediaTransportControlsSession? _activeSession;
    private string _lastSignature = string.Empty;
    private bool _refreshing;
    private bool _disposed;
    private bool _lastMochyPlaying;

    private DateTime _lastProcessProbe = DateTime.MinValue;
    private string? _cachedMochyTitle;

    public MediaService()
    {
        _pollTimer = new DispatcherTimer(DispatcherPriority.Background)
        {
            Interval = TimeSpan.FromSeconds(1)
        };
        _pollTimer.Tick += OnPollTick;
    }

    /// <summary>Raised on the UI thread whenever the current track or playback state changes.</summary>
    public event EventHandler<MediaSnapshot>? MediaChanged;

    public MediaSnapshot Current { get; private set; } = MediaSnapshot.Empty;

    public async Task InitializeAsync()
    {
        try
        {
            _manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();

            // Lambdas keep the service independent of the WinRT event-args type names.
            _manager.SessionsChanged += (_, _) => _ = RefreshAsync();
            _manager.CurrentSessionChanged += (_, _) => _ = RefreshAsync();

            await RefreshAsync();
            _pollTimer.Start();
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar media initialisation failed: " + ex);
        }
    }

    private async void OnPollTick(object? sender, EventArgs e)
    {
        await RefreshAsync();
    }

    private async Task RefreshAsync()
    {
        if (_disposed || _refreshing)
        {
            return;
        }

        _refreshing = true;

        try
        {
            var sessions = _manager?.GetSessions() ?? Array.Empty<GlobalSystemMediaTransportControlsSession>();
            var current = _manager?.GetCurrentSession();

            var session = ChooseSession(sessions, current);

            if (session is null)
            {
                _activeSession = null;

                if (TryProbeMochyProcess(out var windowTitle))
                {
                    Publish(new MediaSnapshot
                    {
                        HasSession = true,
                        IsPlaying = _lastMochyPlaying,
                        Title = string.IsNullOrWhiteSpace(windowTitle) ? MochyDisplayName : windowTitle,
                        Artist = "Mochy Desktop",
                        SourceAppId = "Mochy",
                        SourceName = MochyDisplayName,
                        IsMochy = true
                    });
                }
                else
                {
                    _lastMochyPlaying = false;
                    Publish(MediaSnapshot.Empty);
                }

                return;
            }

            _activeSession = session;

            var isMochy = IsMochySession(session);
            var playback = TryGetPlayback(session);
            var isPlaying = playback?.PlaybackStatus ==
                            GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;

            if (isMochy)
            {
                _lastMochyPlaying = isPlaying;
            }

            string title = string.Empty;
            string artist = string.Empty;
            string album = string.Empty;

            try
            {
                var properties = await session.TryGetMediaPropertiesAsync();

                title = properties?.Title ?? string.Empty;
                artist = properties?.Artist ?? string.Empty;
                album = properties?.AlbumTitle ?? string.Empty;
            }
            catch (Exception ex)
            {
                Debug.WriteLine("AuraBar media properties failed: " + ex.Message);
            }

            var sourceId = SafeSourceId(session);

            if (isMochy)
            {
                // SMTC can expose a blank title while Mochy is still starting up.
                if (string.IsNullOrWhiteSpace(title) && TryProbeMochyProcess(out var windowTitle))
                {
                    title = string.IsNullOrWhiteSpace(windowTitle) ? MochyDisplayName : windowTitle;
                }

                if (string.IsNullOrWhiteSpace(artist))
                {
                    artist = "Mochy Desktop";
                }
            }

            Publish(new MediaSnapshot
            {
                HasSession = true,
                IsPlaying = isPlaying,
                Title = title,
                Artist = artist,
                AlbumTitle = album,
                SourceAppId = sourceId,
                SourceName = isMochy ? MochyDisplayName : FriendlySourceName(sourceId),
                IsMochy = isMochy
            });
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar media refresh failed: " + ex.Message);
        }
        finally
        {
            _refreshing = false;
        }
    }

    /// <summary>
    /// Picks the session to show. A playing Mochy session always wins, then the Windows
    /// current session, then any playing session, then a Mochy session that is paused.
    /// </summary>
    private GlobalSystemMediaTransportControlsSession? ChooseSession(
        IReadOnlyList<GlobalSystemMediaTransportControlsSession> sessions,
        GlobalSystemMediaTransportControlsSession? current)
    {
        var mochy = sessions.FirstOrDefault(IsMochySession);
        var mochyPlaying = mochy is not null && TryGetPlayback(mochy)?.PlaybackStatus ==
            GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;

        if (mochyPlaying)
        {
            return mochy;
        }

        if (current is not null)
        {
            return current;
        }

        var playing = sessions.FirstOrDefault(session =>
            TryGetPlayback(session)?.PlaybackStatus ==
            GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing);

        return playing ?? mochy ?? sessions.FirstOrDefault();
    }

    private static bool IsMochySession(GlobalSystemMediaTransportControlsSession session)
    {
        var id = SafeSourceId(session);

        return id.Contains("mochy", StringComparison.OrdinalIgnoreCase);
    }

    private bool TryProbeMochyProcess(out string windowTitle)
    {
        windowTitle = _cachedMochyTitle ?? string.Empty;

        // Probing every poll would be wasteful; once every four seconds is enough.
        if (DateTime.UtcNow - _lastProcessProbe < TimeSpan.FromSeconds(4))
        {
            return _cachedMochyTitle is not null;
        }

        _lastProcessProbe = DateTime.UtcNow;
        _cachedMochyTitle = null;

        try
        {
            foreach (var process in Process.GetProcessesByName(MochyProcessName))
            {
                using (process)
                {
                    var title = process.MainWindowTitle?.Trim();

                    if (!string.IsNullOrWhiteSpace(title) &&
                        title.Contains(MochyWindowHint, StringComparison.OrdinalIgnoreCase))
                    {
                        _cachedMochyTitle = title;
                        break;
                    }

                    if (!string.IsNullOrWhiteSpace(title))
                    {
                        _cachedMochyTitle = title;
                    }
                    else if (_cachedMochyTitle is null)
                    {
                        _cachedMochyTitle = MochyDisplayName;
                    }
                }
            }
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar Mochy probe failed: " + ex.Message);
        }

        windowTitle = _cachedMochyTitle ?? string.Empty;
        return _cachedMochyTitle is not null;
    }

    private static GlobalSystemMediaTransportControlsSessionPlaybackInfo? TryGetPlayback(
        GlobalSystemMediaTransportControlsSession session)
    {
        try
        {
            return session.GetPlaybackInfo();
        }
        catch
        {
            return null;
        }
    }

    private static string SafeSourceId(GlobalSystemMediaTransportControlsSession session)
    {
        try
        {
            return session.SourceAppUserModelId ?? string.Empty;
        }
        catch
        {
            return string.Empty;
        }
    }

    private static string FriendlySourceName(string sourceId)
    {
        if (string.IsNullOrWhiteSpace(sourceId))
        {
            return "Windows media";
        }

        if (sourceId.Contains("spotify", StringComparison.OrdinalIgnoreCase))
        {
            return "Spotify";
        }

        if (sourceId.Contains("chrome", StringComparison.OrdinalIgnoreCase))
        {
            return "Chrome";
        }

        if (sourceId.Contains("msedge", StringComparison.OrdinalIgnoreCase))
        {
            return "Edge";
        }

        if (sourceId.Contains("firefox", StringComparison.OrdinalIgnoreCase))
        {
            return "Firefox";
        }

        return "Windows media";
    }

    private void Publish(MediaSnapshot snapshot)
    {
        Current = snapshot;

        var signature = string.Join(
            "|",
            snapshot.HasSession,
            snapshot.IsPlaying,
            snapshot.Title,
            snapshot.Artist,
            snapshot.AlbumTitle,
            snapshot.SourceAppId,
            snapshot.IsMochy);

        if (string.Equals(signature, _lastSignature, StringComparison.Ordinal))
        {
            return;
        }

        _lastSignature = signature;
        MediaChanged?.Invoke(this, snapshot);
    }

    private GlobalSystemMediaTransportControlsSession? Session =>
        _activeSession ?? _manager?.GetCurrentSession();

    public async Task TogglePlayPauseAsync()
    {
        try
        {
            var session = Session;
            if (session is null)
            {
                return;
            }

            await session.TryTogglePlayPauseAsync();
            await Task.Delay(120);
            await RefreshAsync();
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar toggle playback failed: " + ex.Message);
        }
    }

    public async Task SkipNextAsync()
    {
        try
        {
            var session = Session;
            if (session is null)
            {
                return;
            }

            await session.TrySkipNextAsync();
            await Task.Delay(120);
            await RefreshAsync();
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar skip next failed: " + ex.Message);
        }
    }

    public async Task SkipPreviousAsync()
    {
        try
        {
            var session = Session;
            if (session is null)
            {
                return;
            }

            await session.TrySkipPreviousAsync();
            await Task.Delay(120);
            await RefreshAsync();
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar skip previous failed: " + ex.Message);
        }
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _pollTimer.Stop();
        _pollTimer.Tick -= OnPollTick;

        _activeSession = null;
        _manager = null;

        MediaChanged = null;
    }
}
