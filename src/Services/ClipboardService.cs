using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Threading;
using AuraBar.Models;

namespace AuraBar.Services;

/// <summary>
/// Polls the Windows clipboard and keeps the last ten text snippets in memory only.
/// Nothing is written to disk; history is discarded when AuraBar exits.
/// </summary>
public sealed class ClipboardService : IDisposable
{
    private const int MaxEntries = 10;
    private const int MaxCharacters = 20000;

    private readonly List<ClipboardEntry> _items = new();
    private readonly DispatcherTimer _timer;
    private bool _disposed;

    public ClipboardService()
    {
        _timer = new DispatcherTimer(DispatcherPriority.Background)
        {
            Interval = TimeSpan.FromMilliseconds(700)
        };
        _timer.Tick += OnTick;
    }

    /// <summary>Raised on the UI thread whenever the history changes.</summary>
    public event EventHandler? HistoryChanged;

    public IReadOnlyList<ClipboardEntry> Items => _items;

    public bool IsTracking { get; private set; }

    public void Start()
    {
        if (_disposed || IsTracking)
        {
            return;
        }

        IsTracking = true;
        _timer.Start();
    }

    public void Stop()
    {
        IsTracking = false;
        _timer.Stop();
    }

    public void Clear()
    {
        if (_items.Count == 0)
        {
            return;
        }

        _items.Clear();
        HistoryChanged?.Invoke(this, EventArgs.Empty);
    }

    public void Forget(ClipboardEntry entry)
    {
        if (_items.Remove(entry))
        {
            HistoryChanged?.Invoke(this, EventArgs.Empty);
        }
    }

    private void OnTick(object? sender, EventArgs e)
    {
        if (_disposed || !IsTracking)
        {
            return;
        }

        var text = TryReadClipboardText();

        if (string.IsNullOrWhiteSpace(text))
        {
            return;
        }

        if (text.Length > MaxCharacters)
        {
            text = text[..MaxCharacters];
        }

        if (_items.Count > 0 && string.Equals(_items[0].Text, text, StringComparison.Ordinal))
        {
            return;
        }

        if (_items.Count > 1 && _items[1].CapturedAt > DateTime.Now.AddSeconds(-1) &&
            string.Equals(_items[1].Text, text, StringComparison.Ordinal))
        {
            // The same text was copied twice in quick succession; keep the existing entry.
            return;
        }

        _items.Insert(0, new ClipboardEntry(text));

        while (_items.Count > MaxEntries)
        {
            _items.RemoveAt(_items.Count - 1);
        }

        HistoryChanged?.Invoke(this, EventArgs.Empty);
    }

    private static string? TryReadClipboardText()
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            try
            {
                return Clipboard.ContainsText() ? Clipboard.GetText(TextDataFormat.UnicodeText) : null;
            }
            catch (COMException)
            {
                Thread.Sleep(25);
            }
            catch (ExternalException)
            {
                Thread.Sleep(25);
            }
            catch (InvalidOperationException)
            {
                Thread.Sleep(25);
            }
        }

        return null;
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _timer.Stop();
        _timer.Tick -= OnTick;
        _items.Clear();
        HistoryChanged = null;
    }
}
