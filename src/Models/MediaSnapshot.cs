namespace AuraBar.Models;

/// <summary>
/// Point-in-time view of the active Windows media session.
/// </summary>
public sealed class MediaSnapshot
{
    public static MediaSnapshot Empty { get; } = new();

    public bool HasSession { get; init; }

    public bool IsPlaying { get; init; }

    public string Title { get; init; } = string.Empty;

    public string Artist { get; init; } = string.Empty;

    public string AlbumTitle { get; init; } = string.Empty;

    /// <summary>SourceAppUserModelId reported by SMTC, for example Spotify.exe.</summary>
    public string SourceAppId { get; init; } = string.Empty;

    /// <summary>Friendly source label such as "Mochy Desktop Music".</summary>
    public string SourceName { get; init; } = string.Empty;

    /// <summary>True when the snapshot came from Mochy Desktop Music.</summary>
    public bool IsMochy { get; init; }
}
