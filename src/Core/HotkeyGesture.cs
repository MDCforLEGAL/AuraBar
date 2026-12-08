using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows.Input;

namespace AuraBar.Core;

/// <summary>
/// A global shortcut such as <c>Ctrl+Alt+K</c>. Parsing is tolerant of spacing, casing and
/// common key aliases, and always requires at least one modifier so a bare letter can never
/// swallow normal typing system-wide.
/// </summary>
public readonly struct HotkeyGesture : IEquatable<HotkeyGesture>
{
    public HotkeyGesture(uint modifiers, uint virtualKey, string display)
    {
        Modifiers = modifiers;
        VirtualKey = virtualKey;
        Display = display;
    }

    public uint Modifiers { get; }

    public uint VirtualKey { get; }

    public string Display { get; }

    public bool IsValid => Modifiers != 0 && VirtualKey != 0;

    public static HotkeyGesture Empty => default;

    public static bool TryParse(string? text, out HotkeyGesture gesture)
    {
        gesture = Empty;

        if (string.IsNullOrWhiteSpace(text))
        {
            return false;
        }

        uint modifiers = 0;
        Key? key = null;

        foreach (var raw in text.Split('+', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var token = raw.Trim();

            switch (token.ToLowerInvariant())
            {
                case "ctrl":
                case "control":
                    modifiers |= NativeMethods.ModControl;
                    continue;
                case "alt":
                    modifiers |= NativeMethods.ModAlt;
                    continue;
                case "shift":
                    modifiers |= NativeMethods.ModShift;
                    continue;
                case "win":
                case "windows":
                case "meta":
                    modifiers |= NativeMethods.ModWin;
                    continue;
            }

            if (key is not null)
            {
                // More than one non-modifier key is not a valid system hotkey.
                return false;
            }

            key = ParseKey(token);
        }

        if (key is null || key == Key.None || modifiers == 0)
        {
            return false;
        }

        var virtualKey = (uint)KeyInterop.VirtualKeyFromKey(key.Value);

        if (virtualKey == 0)
        {
            return false;
        }

        gesture = new HotkeyGesture(modifiers, virtualKey, Format(modifiers, key.Value));
        return true;
    }

    /// <summary>Formats a captured key event the way <see cref="TryParse"/> reads it back.</summary>
    public static string Format(ModifierKeys modifiers, Key key)
    {
        var parts = new List<string>();

        if (modifiers.HasFlag(ModifierKeys.Control))
        {
            parts.Add("Ctrl");
        }

        if (modifiers.HasFlag(ModifierKeys.Alt))
        {
            parts.Add("Alt");
        }

        if (modifiers.HasFlag(ModifierKeys.Shift))
        {
            parts.Add("Shift");
        }

        if (modifiers.HasFlag(ModifierKeys.Windows))
        {
            parts.Add("Win");
        }

        parts.Add(DisplayKey(key));
        return string.Join("+", parts);
    }

    private static string Format(uint modifiers, Key key)
    {
        var parts = new List<string>();

        if ((modifiers & NativeMethods.ModControl) != 0)
        {
            parts.Add("Ctrl");
        }

        if ((modifiers & NativeMethods.ModAlt) != 0)
        {
            parts.Add("Alt");
        }

        if ((modifiers & NativeMethods.ModShift) != 0)
        {
            parts.Add("Shift");
        }

        if ((modifiers & NativeMethods.ModWin) != 0)
        {
            parts.Add("Win");
        }

        parts.Add(DisplayKey(key));
        return string.Join("+", parts);
    }

    private static string DisplayKey(Key key)
    {
        var text = key.ToString();

        return text switch
        {
            "Return" => "Enter",
            "Escape" => "Esc",
            "Next" => "PageDown",
            "Prior" => "PageUp",
            "OemPlus" => "=",
            "OemMinus" => "-",
            "OemComma" => ",",
            "OemPeriod" => ".",
            _ when text.StartsWith("D", StringComparison.Ordinal) && text.Length == 2 &&
                   char.IsDigit(text[1]) => text[1].ToString(),
            _ => text
        };
    }

    private static Key? ParseKey(string token)
    {
        if (token.Length == 1)
        {
            var upper = char.ToUpperInvariant(token[0]);

            if (upper is >= 'A' and <= 'Z')
            {
                return Key.A + (upper - 'A');
            }

            if (upper is >= '0' and <= '9')
            {
                return Key.D0 + (upper - '0');
            }
        }

        return token.ToLowerInvariant() switch
        {
            "space" => Key.Space,
            "enter" or "return" => Key.Enter,
            "esc" or "escape" => Key.Escape,
            "tab" => Key.Tab,
            "insert" or "ins" => Key.Insert,
            "delete" or "del" => Key.Delete,
            "home" => Key.Home,
            "end" => Key.End,
            "pageup" or "pgup" => Key.PageUp,
            "pagedown" or "pgdn" => Key.PageDown,
            "up" => Key.Up,
            "down" => Key.Down,
            "left" => Key.Left,
            "right" => Key.Right,
            "`" or "backtick" => Key.Oem3,
            "-" => Key.OemMinus,
            "=" => Key.OemPlus,
            "," => Key.OemComma,
            "." => Key.OemPeriod,
            "/" => Key.OemQuestion,
            ";" => Key.OemSemicolon,
            "'" => Key.OemQuotes,
            "[" => Key.OemOpenBrackets,
            "]" => Key.OemCloseBrackets,
            "\\" => Key.OemBackslash,
            _ => Enum.TryParse<Key>(token, ignoreCase: true, out var parsed) ? parsed : null
        };
    }

    public bool Equals(HotkeyGesture other) =>
        Modifiers == other.Modifiers && VirtualKey == other.VirtualKey;

    public override bool Equals(object? obj) => obj is HotkeyGesture other && Equals(other);

    public override int GetHashCode() => HashCode.Combine(Modifiers, VirtualKey);

    public override string ToString() => Display;
}
