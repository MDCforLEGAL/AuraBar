using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using AuraBar.Models;

namespace AuraBar.Services;

/// <summary>
/// Persists AI conversations as JSON at %AppData%/AuraBar/chats.json so the chat workspace can
/// reopen, continue and delete past sessions. Writes are atomic and capped to keep the file small.
/// </summary>
public sealed class ChatHistoryService
{
    private const int MaxSessions = 60;
    private const int MaxMessagesPerSession = 240;
    private const int MaxContentLength = 60_000;
    private const int MaxTitleLength = 70;

    private static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true
    };

    private readonly object _gate = new();
    private readonly List<ChatSession> _sessions = new();

    public ChatHistoryService()
    {
        DirectoryPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "AuraBar");
        FilePath = Path.Combine(DirectoryPath, "chats.json");

        Load();
    }

    public string DirectoryPath { get; }

    public string FilePath { get; }

    /// <summary>Snapshot of the saved conversations, newest first.</summary>
    public IReadOnlyList<ChatSession> Sessions
    {
        get
        {
            lock (_gate)
            {
                return _sessions.ToArray();
            }
        }
    }

    /// <summary>Reads the history file, falling back to an empty list when it is missing or invalid.</summary>
    public void Load()
    {
        lock (_gate)
        {
            _sessions.Clear();

            try
            {
                if (!File.Exists(FilePath))
                {
                    return;
                }

                var json = File.ReadAllText(FilePath);
                var file = JsonSerializer.Deserialize<ChatHistoryFile>(json, SerializerOptions);

                if (file?.Sessions is null)
                {
                    return;
                }

                foreach (var session in file.Sessions)
                {
                    var normalized = Normalize(session);
                    if (normalized is not null)
                    {
                        _sessions.Add(normalized);
                    }
                }

                SortAndTrim();
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or NotSupportedException)
            {
                _sessions.Clear();
            }
        }
    }

    /// <summary>Creates or replaces a conversation and returns the stored session.</summary>
    public ChatSession Upsert(string? id, string? title, string? provider, IReadOnlyList<ChatTurn> messages)
    {
        var session = new ChatSession
        {
            Id = string.IsNullOrWhiteSpace(id) ? Guid.NewGuid().ToString("n") : id.Trim(),
            Title = MakeTitle(title, messages),
            Provider = (provider ?? string.Empty).Trim(),
            Messages = messages.Take(MaxMessagesPerSession).Select(Clone).ToList(),
            UpdatedAt = DateTimeOffset.Now
        };

        lock (_gate)
        {
            var index = _sessions.FindIndex(item => string.Equals(item.Id, session.Id, StringComparison.Ordinal));

            if (index >= 0)
            {
                session.CreatedAt = _sessions[index].CreatedAt;
                if (session.CreatedAt == default)
                {
                    session.CreatedAt = session.UpdatedAt;
                }

                _sessions[index] = session;
            }
            else
            {
                _sessions.Add(session);
            }

            SortAndTrim();
        }

        Save();
        return session;
    }

    /// <summary>Removes one saved conversation. Returns false when the id is unknown.</summary>
    public bool Delete(string? id)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            return false;
        }

        bool removed;

        lock (_gate)
        {
            removed = _sessions.RemoveAll(
                item => string.Equals(item.Id, id.Trim(), StringComparison.Ordinal)) > 0;
        }

        if (removed)
        {
            Save();
        }

        return removed;
    }

    /// <summary>Writes the file atomically so a crash cannot truncate the history.</summary>
    public void Save()
    {
        string json;

        lock (_gate)
        {
            json = JsonSerializer.Serialize(
                new ChatHistoryFile { Sessions = _sessions.ToList() },
                SerializerOptions);
        }

        try
        {
            Directory.CreateDirectory(DirectoryPath);

            var temporary = FilePath + ".tmp";

            File.WriteAllText(temporary, json);

            if (File.Exists(FilePath))
            {
                File.Replace(temporary, FilePath, null);
            }
            else
            {
                File.Move(temporary, FilePath);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException)
        {
            // A locked or read-only profile folder must not take the assistant down.
        }
    }

    private void SortAndTrim()
    {
        _sessions.Sort((a, b) => b.UpdatedAt.CompareTo(a.UpdatedAt));

        if (_sessions.Count > MaxSessions)
        {
            _sessions.RemoveRange(MaxSessions, _sessions.Count - MaxSessions);
        }
    }

    private static ChatSession? Normalize(ChatSession session)
    {
        if (session is null)
        {
            return null;
        }

        var messages = new List<ChatTurn>();

        foreach (var message in session.Messages ?? new List<ChatTurn>())
        {
            if (message is null || string.IsNullOrWhiteSpace(message.Content))
            {
                continue;
            }

            messages.Add(Clone(message));

            if (messages.Count >= MaxMessagesPerSession)
            {
                break;
            }
        }

        if (messages.Count == 0)
        {
            return null;
        }

        var createdAt = session.CreatedAt == default ? session.UpdatedAt : session.CreatedAt;
        var updatedAt = session.UpdatedAt == default ? createdAt : session.UpdatedAt;

        return new ChatSession
        {
            Id = string.IsNullOrWhiteSpace(session.Id) ? Guid.NewGuid().ToString("n") : session.Id.Trim(),
            Title = MakeTitle(session.Title, messages),
            Provider = (session.Provider ?? string.Empty).Trim(),
            CreatedAt = createdAt,
            UpdatedAt = updatedAt,
            Messages = messages
        };
    }

    private static ChatTurn Clone(ChatTurn turn) => new()
    {
        Role = string.Equals(turn.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "assistant" : "user",
        Content = turn.Content.Length > MaxContentLength ? turn.Content[..MaxContentLength] : turn.Content,
        At = turn.At == default ? DateTimeOffset.Now : turn.At
    };

    private static string MakeTitle(string? title, IReadOnlyList<ChatTurn> messages)
    {
        var cleaned = Collapse(title);

        if (cleaned.Length > 0)
        {
            return cleaned.Length > MaxTitleLength ? cleaned[..MaxTitleLength].TrimEnd() + "…" : cleaned;
        }

        var firstUser = messages.FirstOrDefault(message =>
            string.Equals(message.Role, "user", StringComparison.OrdinalIgnoreCase));

        var fallback = Collapse(firstUser?.Content);

        if (fallback.Length == 0)
        {
            return "New chat";
        }

        return fallback.Length > MaxTitleLength ? fallback[..MaxTitleLength].TrimEnd() + "…" : fallback;
    }

    private static string Collapse(string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? string.Empty
            : string.Join(' ', value.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).Trim();
}
