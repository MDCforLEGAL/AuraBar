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

/// <summary>Optical glass palette keys persisted in config.json.</summary>
public static class GlassModes
{
    public const string Dark = "dark";
    public const string Light = "light";
}

/// <summary>Mascot personality keys persisted in config.json.</summary>
public static class MascotPersonalities
{
    public const string Calm = "calm";
    public const string Playful = "playful";
    public const string Chatty = "chatty";
}

/// <summary>
/// User configuration persisted as JSON in %AppData%/AuraBar/config.json.
/// </summary>
public sealed class AppSettings
{
    public const string DefaultBaseUrl = "https://api.deepseek.com";
    public const string DefaultModel = "deepseek-chat";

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

    /// <summary>Smoked obsidian glass (<c>dark</c>) or solar quartz glass (<c>light</c>).</summary>
    public string GlassMode { get; set; } = GlassModes.Dark;

    /// <summary>Whether the web UI may play its procedural Web Audio foley ticks.</summary>
    public bool FoleyEnabled { get; set; } = true;

    /// <summary>Whether AuraBar silently checks GitHub Releases for a newer build on startup.</summary>
    public bool CheckForUpdatesOnStartup { get; set; } = true;

    public AiProfile? FindProfile(string? id) =>
        string.IsNullOrWhiteSpace(id)
            ? null
            : Profiles.FirstOrDefault(profile => profile.Id == id);
}
