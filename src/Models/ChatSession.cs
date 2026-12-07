using System;
using System.Collections.Generic;

namespace AuraBar.Models;

/// <summary>One message inside a saved AI conversation.</summary>
public sealed class ChatTurn
{
    /// <summary>"user" or "assistant".</summary>
    public string Role { get; set; } = "user";

    public string Content { get; set; } = string.Empty;

    public DateTimeOffset At { get; set; } = DateTimeOffset.Now;
}

/// <summary>A saved AI conversation with an auto-generated title and timestamps.</summary>
public sealed class ChatSession
{
    public string Id { get; set; } = Guid.NewGuid().ToString("n");

    public string Title { get; set; } = "New chat";

    public string Provider { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.Now;

    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.Now;

    public List<ChatTurn> Messages { get; set; } = new();
}

/// <summary>On-disk shape of %AppData%/AuraBar/chats.json.</summary>
public sealed class ChatHistoryFile
{
    public int Version { get; set; } = 1;

    public List<ChatSession> Sessions { get; set; } = new();
}
