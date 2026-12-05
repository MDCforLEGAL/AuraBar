using System;
using System.Runtime.InteropServices;

namespace AuraBar.Core;

/// <summary>
/// Thin P/Invoke layer over the Win32 APIs AuraBar needs: global hotkeys and synthetic
/// keyboard input for the focus-safe clipboard capture.
/// </summary>
internal static class NativeMethods
{
    public const int WmHotkey = 0x0312;

    public const uint ModAlt = 0x0001;
    public const uint ModControl = 0x0002;
    public const uint ModShift = 0x0004;
    public const uint ModWin = 0x0008;
    public const uint ModNoRepeat = 0x4000;

    public const uint VkShift = 0x10;
    public const uint VkControl = 0x11;
    public const uint VkMenu = 0x12;
    public const uint VkSpace = 0x20;
    public const uint VkLeftWin = 0x5B;
    public const uint VkRightWin = 0x5C;
    public const uint VkC = 0x43;

    private const uint InputKeyboard = 1;
    private const uint KeyEventFExtendedKey = 0x0001;
    private const uint KeyEventFKeyUp = 0x0002;
    private const uint KeyEventFScanCode = 0x0008;
    private const uint MapVkToScanCode = 0;

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [DllImport("user32.dll")]
    public static extern uint MapVirtualKey(uint uCode, uint uMapType);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool GetCursorPos(out POINT point);

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT
    {
        public int X;
        public int Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct INPUT
    {
        public uint Type;
        public InputUnion Data;
    }

    [StructLayout(LayoutKind.Explicit)]
    public struct InputUnion
    {
        [FieldOffset(0)] public MOUSEINPUT Mouse;
        [FieldOffset(0)] public KEYBDINPUT Keyboard;
        [FieldOffset(0)] public HARDWAREINPUT Hardware;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct MOUSEINPUT
    {
        public int Dx;
        public int Dy;
        public uint MouseData;
        public uint Flags;
        public uint Time;
        public IntPtr ExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT
    {
        public ushort VirtualKey;
        public ushort ScanCode;
        public uint Flags;
        public uint Time;
        public IntPtr ExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct HARDWAREINPUT
    {
        public uint Msg;
        public ushort ParamL;
        public ushort ParamH;
    }

    /// <summary>
    /// Presses or releases a virtual key using scan-code input events, which is the most
    /// compatible form of synthetic keyboard input for Win32, UWP and Electron targets.
    /// </summary>
    public static void SendKey(uint virtualKey, bool keyUp)
    {
        var scanCode = (ushort)MapVirtualKey(virtualKey, MapVkToScanCode);
        var flags = KeyEventFScanCode;
        if (keyUp)
        {
            flags |= KeyEventFKeyUp;
        }

        if (virtualKey is VkLeftWin or VkRightWin)
        {
            flags |= KeyEventFExtendedKey;
        }

        var input = new INPUT
        {
            Type = InputKeyboard,
            Data = new InputUnion
            {
                Keyboard = new KEYBDINPUT
                {
                    VirtualKey = 0,
                    ScanCode = scanCode,
                    Flags = flags,
                    Time = 0,
                    ExtraInfo = IntPtr.Zero
                }
            }
        };

        SendInput(1, new[] { input }, Marshal.SizeOf<INPUT>());
    }

    /// <summary>Sends Ctrl + C, after making sure the Alt/Shift/Win keys are released.</summary>
    public static void SendCopyShortcut()
    {
        SendKey(VkControl, keyUp: false);
        SendKey(VkC, keyUp: false);
        SendKey(VkC, keyUp: true);
        SendKey(VkControl, keyUp: true);
    }

    /// <summary>Releases modifier keys that may still be physically held while the hotkey fires.</summary>
    public static void ReleaseModifiers()
    {
        SendKey(VkMenu, keyUp: true);
        SendKey(VkControl, keyUp: true);
        SendKey(VkShift, keyUp: true);
        SendKey(VkLeftWin, keyUp: true);
        SendKey(VkRightWin, keyUp: true);
    }
}
