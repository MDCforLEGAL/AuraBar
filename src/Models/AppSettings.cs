using System.Collections.Generic;
using System.Linq;

namespace AuraBar.Models;

/// <summary>Notch shape style keys persisted in config.json.</summary>
public static class NotchShapes
{
    public const string Notch = "notch";
    public const string Island = "island";
}

/// <summary>Idle pill size keys persisted in config.json.</summary>
public static class NotchSizes
{
    public const string Compact = "compact";
    public const string Normal = "normal";
    public const string Wide = "wide";
}

/// <summary>Accent glow theme keys persisted in config.json.</summary>
public static class AccentThemes
{
    public const string Cyber = "cyber";
    public const string Amber = "amber";
    public const string DeepSeek = "deepseek";
    public const string Emerald = "emerald";
    public const string Stealth = "stealth";
}

/// <summary>Shell material keys persisted in config.json.</summary>
public static class GlassModes
{
    /// <summary>Smoked optical glass over true black.</summary>
    public const string Dark = "dark";

    /// <summary>Solar quartz glass.</summary>
    public const string Light = "light";

    /// <summary>100% flat #000000 shell: no blur, no translucency, no specular pass.</summary>
    public const string PureOled = "pureoled";

    /// <summary>Clean Liquid Glass: refractive optical depth with a selectable sub-preset.</summary>
    public const string CleanLiquid = "cleanliquid";
}

/// <summary>Optical sub-presets for Clean Liquid Glass.</summary>
public static class LiquidPresets
{
    /// <summary>Crystal-clear water droplet with clean inner lensing.</summary>
    public const string Hydro = "hydro";

    /// <summary>Chromatic dispersion on a 1px outer specular rim.</summary>
    public const string Prism = "prism";

    /// <summary>Soft frosted micro-diffusion with satin reflections.</summary>
    public const string Velvet = "velvet";
}

/// <summary>Mascot personality keys persisted in config.json.</summary>
public static class MascotPersonalities
{
    public const string Calm = "calm";
    public const string Playful = "playful";
    public const string Chatty = "chatty";
}

/// <summary>Global shortcut slots users can rebind.</summary>
public static class HotkeyActions
{
    public const string ToggleChat = "toggleChat";
    public const string CaptureSelection = "captureSelection";
    public const string ToggleVoice = "toggleVoice";
    public const string ToggleNotch = "toggleNotch";
}

/// <summary>
/// The four rebindable global shortcuts. Gestures use the canonical
/// <c>Ctrl+Alt+K</c> form and are parsed by <see cref="Core.HotkeyGesture"/>.
/// </summary>
public sealed class KeybindSettings
{
    public string ToggleChat { get; set; } = "Alt+Space";

    public string CaptureSelection { get; set; } = "Alt+Shift+S";

    public string ToggleVoice { get; set; } = "Alt+Shift+V";

    public string ToggleNotch { get; set; } = "Alt+Shift+H";

    public string Get(string action) => action switch
    {
        HotkeyActions.CaptureSelection => CaptureSelection,
        HotkeyActions.ToggleVoice => ToggleVoice,
        HotkeyActions.ToggleNotch => ToggleNotch,
        _ => ToggleChat
    };

    public void Set(string action, string gesture)
    {
        switch (action)
        {
            case HotkeyActions.CaptureSelection:
                CaptureSelection = gesture;
                break;
            case HotkeyActions.ToggleVoice:
                ToggleVoice = gesture;
                break;
            case HotkeyActions.ToggleNotch:
                ToggleNotch = gesture;
                break;
            default:
                ToggleChat = gesture;
                break;
        }
    }
}

/// <summary>
/// User configuration persisted as JSON in %AppData%/AuraBar/config.json.
/// </summary>
public sealed class AppSettings
{
    public const string DefaultBaseUrl = "https://api.deepseek.com";
    public const string DefaultModel = "deepseek-chat";

    public const int MinAutoCollapseSeconds = 2;
    public const int MaxAutoCollapseSeconds = 15;
    public const int DefaultAutoCollapseSeconds = 4;

    public List<AiProfile> Profiles { get; set; } = new();

    /// <summary>Id of the profile used for new requests.</summary>
    public string ActiveProfileId { get; set; } = string.Empty;

    /// <summary>Legacy single-provider key. Migrated into <see cref="Profiles"/> on load.</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Legacy single-provider base URL. Migrated into <see cref="Profiles"/> on load.</summary>
    public string BaseUrl { get; set; } = DefaultBaseUrl;

    /// <summary>Legacy single-provider model. Migrated into <see cref="Profiles"/> on load.</summary>
    public string Model { get; set; } = DefaultModel;

    public string NotchShape { get; set; } = NotchShapes.Notch;

    public string NotchSize { get; set; } = NotchSizes.Normal;

    public string AccentTheme { get; set; } = AccentThemes.Cyber;

    /// <summary>Background opacity of the glass shell, 0.35–1.0.</summary>
    public double BackgroundOpacity { get; set; } = 0.92;

    public bool MascotEnabled { get; set; } = true;

    public string MascotPersonality { get; set; } = MascotPersonalities.Playful;

    public bool ClipboardHistoryEnabled { get; set; } = true;

    /// <summary>Smoked obsidian glass (<c>dark</c>), solar quartz (<c>light</c>), flat OLED
    /// (<c>pureoled</c>) or Clean Liquid Glass (<c>cleanliquid</c>).</summary>
    public string GlassMode { get; set; } = GlassModes.Dark;

    /// <summary>Clean Liquid Glass optical preset: <c>hydro</c>, <c>prism</c> or <c>velvet</c>.</summary>
    public string LiquidPreset { get; set; } = LiquidPresets.Hydro;

    /// <summary>Whether the web UI may play its procedural Web Audio foley ticks.</summary>
    public bool FoleyEnabled { get; set; } = true;

    /// <summary>Whether AuraBar silently checks GitHub Releases for a newer build on startup.</summary>
    public bool CheckForUpdatesOnStartup { get; set; } = true;

    /// <summary>Whether hovering the idle notch blooms it open without a click.</summary>
    public bool AutoHoverExpand { get; set; } = true;

    /// <summary>Seconds the expanded notch waits after the pointer leaves before collapsing (2–15).</summary>
    public int AutoCollapseSeconds { get; set; } = DefaultAutoCollapseSeconds;

    /// <summary>Whether the microphone button and voice hotkey may start recognition.</summary>
    public bool VoiceControlEnabled { get; set; }

    /// <summary>Customizable global shortcuts.</summary>
    public KeybindSettings Keybinds { get; set; } = new();

    public AiProfile? FindProfile(string? id) =>
        string.IsNullOrWhiteSpace(id)
            ? null
            : Profiles.FirstOrDefault(profile => profile.Id == id);
}
