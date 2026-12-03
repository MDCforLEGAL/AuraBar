using System;
using System.Windows.Interop;

namespace AuraBar.Core;

/// <summary>
/// Registers a system-wide hotkey on a window handle and raises a callback whenever it fires.
/// </summary>
public sealed class HotkeyManager : IDisposable
{
    private const int DefaultHotkeyId = 0xA17B;

    private readonly IntPtr _windowHandle;
    private readonly int _id;
    private HwndSource? _source;
    private Action? _callback;
    private bool _registered;
    private bool _disposed;

    public HotkeyManager(IntPtr windowHandle, int id = DefaultHotkeyId)
    {
        if (windowHandle == IntPtr.Zero)
        {
            throw new ArgumentException("A valid window handle is required to register a hotkey.", nameof(windowHandle));
        }

        _windowHandle = windowHandle;
        _id = id;
    }

    public bool IsRegistered => _registered;

    /// <summary>
    /// Attempts to register the hotkey. Returns false when another application already owns
    /// the combination, which is the common case for Alt + Space (the system window menu).
    /// </summary>
    public bool TryRegister(uint modifiers, uint virtualKey, Action callback)
    {
        if (_disposed)
        {
            throw new ObjectDisposedException(nameof(HotkeyManager));
        }

        ArgumentNullException.ThrowIfNull(callback);

        _callback = callback;
        _source = HwndSource.FromHwnd(_windowHandle);
        _source?.AddHook(WndProc);

        _registered = NativeMethods.RegisterHotKey(
            _windowHandle,
            _id,
            modifiers | NativeMethods.ModNoRepeat,
            virtualKey);

        if (!_registered && _source is not null)
        {
            _source.RemoveHook(WndProc);
            _source = null;
            _callback = null;
        }

        return _registered;
    }

    private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (msg == NativeMethods.WmHotkey && wParam.ToInt32() == _id)
        {
            handled = true;
            _callback?.Invoke();
        }

        return IntPtr.Zero;
    }

    public void Unregister()
    {
        if (_registered)
        {
            NativeMethods.UnregisterHotKey(_windowHandle, _id);
            _registered = false;
        }

        _source?.RemoveHook(WndProc);
        _source = null;
        _callback = null;
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        Unregister();
        _disposed = true;
    }
}
