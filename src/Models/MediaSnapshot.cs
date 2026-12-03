using System;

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
}
