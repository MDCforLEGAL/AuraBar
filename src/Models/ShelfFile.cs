using System;
using System.Collections.Generic;
using System.IO;

namespace AuraBar.Models;

/// <summary>A file temporarily held on AuraBar's drag-and-drop shelf.</summary>
public sealed class ShelfFile
{
    private const int MaxTextFileBytes = 512 * 1024;

    private static readonly HashSet<string> TextExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".txt", ".md", ".markdown", ".cs", ".xaml", ".js", ".jsx", ".ts", ".tsx", ".py", ".rb", ".go",
        ".rs", ".java", ".kt", ".c", ".h", ".cpp", ".hpp", ".csproj", ".sln", ".json", ".xml", ".yml",
        ".yaml", ".html", ".htm", ".css", ".scss", ".sql", ".sh", ".ps1", ".bat", ".ini", ".toml",
        ".cfg", ".conf", ".log", ".csv", ".env", ".gitignore", ".editorconfig"
    };

    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg", ".ico"
    };

    private static readonly HashSet<string> AudioExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".wma"
    };

    private static readonly HashSet<string> VideoExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp4", ".mkv", ".mov", ".avi", ".webm", ".wmv"
    };

    private static readonly HashSet<string> ArchiveExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".zip", ".rar", ".7z", ".tar", ".gz", ".bz2"
    };

    public ShelfFile(string path)
    {
        Path = path;
        Name = System.IO.Path.GetFileName(path);
        Extension = System.IO.Path.GetExtension(path).ToLowerInvariant();

        long bytes = 0;
        try
        {
            var info = new FileInfo(path);
            if (info.Exists)
            {
                bytes = info.Length;
                Exists = true;
            }
        }
        catch (Exception)
        {
            // Unreadable files still stay on the shelf, with a size hint of 0.
        }

        SizeText = FormatSize(bytes);
        CanReadAsText = TextExtensions.Contains(Extension);
        Glyph = PickGlyph();
    }

    public string Path { get; }

    public string Name { get; }

    public string Extension { get; }

    public string SizeText { get; }

    /// <summary>Segoe MDL2 Assets glyph matching the file type.</summary>
    public string Glyph { get; }

    public bool CanReadAsText { get; }

    public bool Exists { get; }

    public string DetailText => CanReadAsText ? SizeText + " · text" : SizeText;

    /// <summary>Reads the file as text when it is a reasonable size. Returns null when it is not readable.</summary>
    public string? TryReadText(int maxCharacters = 16000)
    {
        if (!CanReadAsText)
        {
            return null;
        }

        try
        {
            var info = new FileInfo(Path);
            if (!info.Exists || info.Length > MaxTextFileBytes)
            {
                return null;
            }

            var text = File.ReadAllText(Path);

            return text.Length > maxCharacters ? text[..maxCharacters] + "\n…(truncated)" : text;
        }
        catch (Exception)
        {
            return null;
        }
    }

    private string PickGlyph()
    {
        if (ImageExtensions.Contains(Extension))
        {
            return "\uEB9F";
        }

        if (AudioExtensions.Contains(Extension))
        {
            return "\uE8D6";
        }

        if (VideoExtensions.Contains(Extension))
        {
            return "\uE714";
        }

        if (ArchiveExtensions.Contains(Extension))
        {
            return "\uE7B8";
        }

        return CanReadAsText ? "\uE8A5" : "\uE7C3";
    }

    private static string FormatSize(long bytes)
    {
        if (bytes <= 0)
        {
            return "empty";
        }

        if (bytes < 1024)
        {
            return bytes + " B";
        }

        if (bytes < 1024 * 1024)
        {
            return (bytes / 1024.0).ToString("0.#") + " KB";
        }

        if (bytes < 1024L * 1024 * 1024)
        {
            return (bytes / (1024.0 * 1024)).ToString("0.#") + " MB";
        }

        return (bytes / (1024.0 * 1024 * 1024)).ToString("0.##") + " GB";
    }
}
