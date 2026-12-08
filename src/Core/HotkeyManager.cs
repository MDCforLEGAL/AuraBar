using System;
using System.Collections.Generic;
using System.Windows.Interop;

namespace AuraBar.Core;

/// <summary>
/// Registers several system-wide hotkeys on one window handle and raises the matching
/// callback whenever one fires. Registrations can be replaced at runtime when the user
/// rebinds a shortcut in Settings.
/// </summary>
public sealed class HotkeyManager : IDisposable
{
    private const int FirstHotkeyId = 0xA170;

    private readonly IntPtr _windowHandle;
    private readonly Dictionary<int, Action> _callbacks = new();
    private HwndSource? _source;
    private bool _disposed;

    public HotkeyManager(IntPtr windowHandle)
    {
        if (windowHandle == IntPtr.Zero)
        {
            throw new ArgumentException("A valid window handle is required to register a hotkey.", nameof(windowHandle));
        }

        _windowHandle = windowHandle;
    }

    public int RegisteredCount => _callbacks.Count;

    /// <summary>
    /// Removes every registration and registers the supplied gestures. Returns the gestures
    /// another application already owns so the caller can surface a useful message.
    /// </summary>
    public IReadOnlyList<string> RegisterAll(IReadOnlyList<(string Name, HotkeyGesture Gesture, Action Callback)> bindings)
    {
        if (_disposed)
        {
            throw new ObjectDisposedException(nameof(HotkeyManager));
        }

        UnregisterAll();

        _source = HwndSource.FromHwnd(_windowHandle);
        _source?.AddHook(WndProc);

        var conflicts = new List<string>();
        var id = FirstHotkeyId;

        foreach (var binding in bindings)
        {
            if (!binding.Gesture.IsValid)
            {
                continue;
            }

            if (!NativeMethods.RegisterHotKey(
                    _windowHandle,
                    id,
                    binding.Gesture.Modifiers | NativeMethods.ModNoRepeat,
                    binding.Gesture.VirtualKey))
            {
                conflicts.Add(binding.Gesture.Display);
                continue;
            }

            _callbacks[id] = binding.Callback;
            id++;
        }

        if (_callbacks.Count == 0)
        {
            _source?.RemoveHook(WndProc);
            _source = null;
        }

        return conflicts;
    }

    /// <summary>Back-compatible single registration used during early startup.</summary>
    public bool TryRegister(uint modifiers, uint virtualKey, Action callback) =>
        RegisterAll(new[]
        {
            ("hotkey", new HotkeyGesture(modifiers, virtualKey, "Alt+Space"), callback)
        }).Count == 0;

    public void UnregisterAll()
    {
        foreach (var id in _callbacks.Keys)
        {
            NativeMethods.UnregisterHotKey(_windowHandle, id);
        }

        _callbacks.Clear();
        _source?.RemoveHook(WndProc);
        _source = null;
    }

    private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (msg == NativeMethods.WmHotkey && _callbacks.TryGetValue(wParam.ToInt32(), out var callback))
        {
            handled = true;
            callback();
        }

        return IntPtr.Zero;
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        UnregisterAll();
        _disposed = true;
    }
}
