using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using AuraBar.Models;

namespace AuraBar.Services;

/// <summary>
/// Loads and saves AuraBar configuration as JSON at %AppData%/AuraBar/config.json.
/// </summary>
public sealed class SettingsService
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly string[] ValidShapes = { NotchShapes.Notch, NotchShapes.Island };
    private static readonly string[] ValidSizes = { NotchSizes.Compact, NotchSizes.Normal, NotchSizes.Wide };
    private static readonly string[] ValidThemes =
    {
        AccentThemes.Cyber, AccentThemes.Amber, AccentThemes.DeepSeek, AccentThemes.Emerald, AccentThemes.Stealth
    };
    private static readonly string[] ValidGlassModes = { GlassModes.Dark, GlassModes.Light, GlassModes.PureOled };
    private static readonly string[] ValidPersonalities =
    {
        MascotPersonalities.Calm, MascotPersonalities.Playful, MascotPersonalities.Chatty
    };

    private readonly object _gate = new();

    public SettingsService()
    {
        DirectoryPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "AuraBar");
        FilePath = Path.Combine(DirectoryPath, "config.json");
        Current = Load();
    }

    public string DirectoryPath { get; }

    public string FilePath { get; }

    public AppSettings Current { get; private set; } = new();

    /// <summary>Reads the config file, falling back to defaults when it is missing or invalid.</summary>
    public AppSettings Load()
    {
        lock (_gate)
        {
            AppSettings settings;

            try
            {
                if (!File.Exists(FilePath))
                {
                    Current = Normalize(new AppSettings());
                    return Current;
                }

                var json = File.ReadAllText(FilePath);
                settings = JsonSerializer.Deserialize<AppSettings>(json, SerializerOptions) ?? new AppSettings();
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or NotSupportedException)
            {
                settings = new AppSettings();
            }

            Current = Normalize(settings);
            return Current;
        }
    }

    /// <summary>Writes the current settings atomically so a crash cannot truncate the config.</summary>
    public void Save()
    {
        lock (_gate)
        {
            Directory.CreateDirectory(DirectoryPath);

            var json = JsonSerializer.Serialize(Current, SerializerOptions);
            var tempPath = FilePath + ".tmp";

            File.WriteAllText(tempPath, json);
            File.Move(tempPath, FilePath, overwrite: true);
        }
    }

    /// <summary>Returns the active profile, creating a default one when the list is empty.</summary>
    public static AiProfile? ResolveActiveProfile(AppSettings settings)
    {
        if (settings.Profiles.Count == 0)
        {
            return null;
        }

        return settings.FindProfile(settings.ActiveProfileId) ?? settings.Profiles[0];
    }

    /// <summary>Brings a deserialized config into a valid, self-consistent state.</summary>
    public static AppSettings Normalize(AppSettings settings)
    {
        settings.Profiles ??= new List<AiProfile>();

        // Drop profiles that lost their identity, then migrate the legacy single-provider fields.
        settings.Profiles = settings.Profiles
            .Where(profile => profile is not null)
            .ToList();

        foreach (var profile in settings.Profiles)
        {
            if (string.IsNullOrWhiteSpace(profile.Id))
            {
                profile.Id = Guid.NewGuid().ToString("N");
            }

            if (string.IsNullOrWhiteSpace(profile.Name))
            {
                profile.Name = "Custom";
            }

            if (string.IsNullOrWhiteSpace(profile.BaseUrl))
            {
                profile.BaseUrl = AppSettings.DefaultBaseUrl;
            }

            // Early builds shipped the marketing host instead of the API host.
            if (string.Equals(profile.BaseUrl.Trim().TrimEnd('/'), "https://deepseek.com", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(profile.BaseUrl.Trim().TrimEnd('/'), "http://deepseek.com", StringComparison.OrdinalIgnoreCase))
            {
                profile.BaseUrl = AppSettings.DefaultBaseUrl;
            }

            if (string.IsNullOrWhiteSpace(profile.Model))
            {
                profile.Model = AppSettings.DefaultModel;
            }
        }

        var hasLegacyKey = !string.IsNullOrWhiteSpace(settings.ApiKey);

        if (settings.Profiles.Count == 0)
        {
            var migrated = AiProfile.CreatePreset(hasLegacyKey ? "custom" : "deepseek");
            migrated.Name = hasLegacyKey ? "My AI" : migrated.Name;

            if (hasLegacyKey)
            {
                migrated.ApiKey = settings.ApiKey.Trim();
            }

            if (!string.IsNullOrWhiteSpace(settings.BaseUrl))
            {
                migrated.BaseUrl = settings.BaseUrl.Trim();
            }

            if (!string.IsNullOrWhiteSpace(settings.Model))
            {
                migrated.Model = settings.Model.Trim();
            }

            settings.Profiles.Add(migrated);
        }
        else if (hasLegacyKey && !settings.Profiles.Any(profile => profile.IsConfigured))
        {
            settings.Profiles[0].ApiKey = settings.ApiKey.Trim();
        }

        if (string.IsNullOrWhiteSpace(settings.ActiveProfileId) ||
            settings.FindProfile(settings.ActiveProfileId) is null)
        {
            settings.ActiveProfileId = settings.Profiles[0].Id;
        }

        if (!ValidShapes.Contains(settings.NotchShape))
        {
            settings.NotchShape = NotchShapes.Notch;
        }

        if (!ValidSizes.Contains(settings.NotchSize))
        {
            settings.NotchSize = NotchSizes.Normal;
        }

        if (!ValidThemes.Contains(settings.AccentTheme))
        {
            settings.AccentTheme = AccentThemes.Cyber;
        }

        if (!ValidGlassModes.Contains(settings.GlassMode))
        {
            settings.GlassMode = GlassModes.Dark;
        }

        if (!ValidPersonalities.Contains(settings.MascotPersonality))
        {
            settings.MascotPersonality = MascotPersonalities.Playful;
        }

        settings.BackgroundOpacity = Math.Clamp(settings.BackgroundOpacity, 0.35, 1.0);

        // Pure OLED is opaque by definition; keep the glass opacity for when it returns.
        if (settings.GlassMode == GlassModes.PureOled)
        {
            settings.BackgroundOpacity = 1.0;
        }

        settings.AutoCollapseSeconds = Math.Clamp(
            settings.AutoCollapseSeconds,
            AppSettings.MinAutoCollapseSeconds,
            AppSettings.MaxAutoCollapseSeconds);

        settings.Keybinds ??= new KeybindSettings();

        // Drop unparseable bindings instead of registering a shortcut with no key.
        settings.Keybinds.ToggleChat = NormalizeGesture(settings.Keybinds.ToggleChat, "Alt+Space");
        settings.Keybinds.CaptureSelection = NormalizeGesture(settings.Keybinds.CaptureSelection, "Alt+Shift+S");
        settings.Keybinds.ToggleVoice = NormalizeGesture(settings.Keybinds.ToggleVoice, "Alt+Shift+V");
        settings.Keybinds.ToggleNotch = NormalizeGesture(settings.Keybinds.ToggleNotch, "Alt+Shift+H");

        return settings;
    }

    private static string NormalizeGesture(string? gesture, string fallback) =>
        Core.HotkeyGesture.TryParse(gesture, out var parsed) ? parsed.Display : fallback;
}
