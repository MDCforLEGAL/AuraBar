using System;
using System.IO;
using System.Text.Json;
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
        PropertyNameCaseInsensitive = true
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
            try
            {
                if (!File.Exists(FilePath))
                {
                    Current = new AppSettings();
                    return Current;
                }

                var json = File.ReadAllText(FilePath);
                var settings = JsonSerializer.Deserialize<AppSettings>(json, SerializerOptions) ?? new AppSettings();

                if (string.IsNullOrWhiteSpace(settings.BaseUrl))
                {
                    settings.BaseUrl = AppSettings.DefaultBaseUrl;
                }

                if (string.IsNullOrWhiteSpace(settings.Model))
                {
                    settings.Model = AppSettings.DefaultModel;
                }

                Current = settings;
                return Current;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
            {
                Current = new AppSettings();
                return Current;
            }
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
}
