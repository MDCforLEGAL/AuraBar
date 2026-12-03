namespace AuraBar.Models;

/// <summary>
/// User configuration persisted as JSON in %AppData%/AuraBar/config.json.
/// </summary>
public sealed class AppSettings
{
    public const string DefaultBaseUrl = "https://deepseek.com";
    public const string DefaultModel = "deepseek-chat";

    /// <summary>Provider API key. Stored locally in plain text, never transmitted anywhere except the configured endpoint.</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>OpenAI-compatible base URL, e.g. https://api.deepseek.com or https://api.openai.com.</summary>
    public string BaseUrl { get; set; } = DefaultBaseUrl;

    /// <summary>Chat model name, e.g. deepseek-chat or gpt-4o-mini.</summary>
    public string Model { get; set; } = DefaultModel;

    public AppSettings Clone() => new()
    {
        ApiKey = ApiKey,
        BaseUrl = BaseUrl,
        Model = Model
    };
}
