using System;

namespace AuraBar.Models;

/// <summary>Wire protocol used by an AI profile.</summary>
public enum AiProfileKind
{
    /// <summary>OpenAI-style <c>/v1/chat/completions</c> streaming (OpenAI, DeepSeek, Freebuff, most gateways).</summary>
    OpenAiCompatible,

    /// <summary>Anthropic <c>/v1/messages</c> streaming (Claude).</summary>
    Anthropic
}

/// <summary>
/// One saved AI provider configuration. AuraBar keeps several of these and streams
/// requests through whichever profile is active.
/// </summary>
public sealed class AiProfile
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");

    public string Name { get; set; } = "Custom";

    public AiProfileKind Kind { get; set; } = AiProfileKind.OpenAiCompatible;

    /// <summary>API base URL, e.g. https://api.deepseek.com or https://api.anthropic.com.</summary>
    public string BaseUrl { get; set; } = AppSettings.DefaultBaseUrl;

    public string ApiKey { get; set; } = string.Empty;

    public string Model { get; set; } = AppSettings.DefaultModel;

    /// <summary>Preset key the profile was created from: freebuff, deepseek, claude, openai or custom.</summary>
    public string PresetKey { get; set; } = "custom";

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey);

    public string KindText => Kind == AiProfileKind.Anthropic ? "Anthropic API" : "OpenAI-compatible";

    public AiProfile Clone() => new()
    {
        Id = Id,
        Name = Name,
        Kind = Kind,
        BaseUrl = BaseUrl,
        ApiKey = ApiKey,
        Model = Model,
        PresetKey = PresetKey
    };

    /// <summary>Creates a profile pre-filled with a provider's documented defaults.</summary>
    public static AiProfile CreatePreset(string presetKey)
    {
        switch ((presetKey ?? string.Empty).Trim().ToLowerInvariant())
        {
            case "freebuff":
                return new AiProfile
                {
                    Name = "Freebuff",
                    PresetKey = "freebuff",
                    Kind = AiProfileKind.OpenAiCompatible,
                    BaseUrl = "https://freebuff.com/api/v1/paid",
                    Model = "gpt-4o-mini"
                };

            case "deepseek":
                return new AiProfile
                {
                    Name = "DeepSeek",
                    PresetKey = "deepseek",
                    Kind = AiProfileKind.OpenAiCompatible,
                    BaseUrl = "https://api.deepseek.com",
                    Model = "deepseek-chat"
                };

            case "claude":
                return new AiProfile
                {
                    Name = "Claude",
                    PresetKey = "claude",
                    Kind = AiProfileKind.Anthropic,
                    BaseUrl = "https://api.anthropic.com",
                    Model = "claude-sonnet-4-5"
                };

            case "openai":
                return new AiProfile
                {
                    Name = "OpenAI",
                    PresetKey = "openai",
                    Kind = AiProfileKind.OpenAiCompatible,
                    BaseUrl = "https://api.openai.com",
                    Model = "gpt-4o-mini"
                };

            default:
                return new AiProfile
                {
                    Name = "Custom",
                    PresetKey = "custom",
                    Kind = AiProfileKind.OpenAiCompatible,
                    BaseUrl = "https://api.openai.com",
                    Model = "gpt-4o-mini"
                };
        }
    }
}
