namespace AuraBar.Models;

/// <summary>
/// A single OpenAI/DeepSeek compatible chat message.
/// </summary>
public sealed record AiMessage(string Role, string Content)
{
    public static AiMessage System(string content) => new("system", content);

    public static AiMessage User(string content) => new("user", content);

    public static AiMessage Assistant(string content) => new("assistant", content);
}
