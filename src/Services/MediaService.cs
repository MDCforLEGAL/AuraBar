using System;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows.Threading;
using AuraBar.Models;
using Windows.Media.Control;

namespace AuraBar.Services;

/// <summary>
/// Tracks the active Windows media session (Spotify, Chrome, Groove, …) through the
/// GlobalSystemMediaTransportControlsSessionManager and exposes transport controls.
/// </summary>
public sealed class MediaService : IDisposable
{
    private readonly DispatcherTimer _pollTimer;

    private GlobalSystemMediaTransportControlsSessionManager? _manager;
    private string _lastSignature = string.Empty;
    private bool _refreshing;
    private bool _disposed;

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
            var session = _manager?.GetCurrentSession();

            if (session is null)
            {
                Publish(MediaSnapshot.Empty);
                return;
            }

            var playback = session.GetPlaybackInfo();
            var isPlaying = playback?.PlaybackStatus ==
                            GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;

            var properties = await session.TryGetMediaPropertiesAsync();

            Publish(new MediaSnapshot
            {
                HasSession = true,
                IsPlaying = isPlaying,
                Title = properties?.Title ?? string.Empty,
                Artist = properties?.Artist ?? string.Empty,
                AlbumTitle = properties?.AlbumTitle ?? string.Empty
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

    private void Publish(MediaSnapshot snapshot)
    {
        Current = snapshot;

        var signature = string.Join(
            "|",
            snapshot.HasSession,
            snapshot.IsPlaying,
            snapshot.Title,
            snapshot.Artist,
            snapshot.AlbumTitle);

        if (string.Equals(signature, _lastSignature, StringComparison.Ordinal))
        {
            return;
        }

        _lastSignature = signature;
        MediaChanged?.Invoke(this, snapshot);
    }

    public async Task TogglePlayPauseAsync()
    {
        try
        {
            var session = _manager?.GetCurrentSession();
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
            var session = _manager?.GetCurrentSession();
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
            var session = _manager?.GetCurrentSession();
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

        _manager = null;

        MediaChanged = null;
    }
}
