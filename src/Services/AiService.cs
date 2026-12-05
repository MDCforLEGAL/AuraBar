using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using AuraBar.Models;

namespace AuraBar.Services;

/// <summary>
/// Raised when the configured AI endpoint returns an error or cannot be reached.
/// </summary>
public sealed class AiServiceException : Exception
{
    public AiServiceException(string message, Exception? innerException = null)
        : base(message, innerException)
    {
    }
}

/// <summary>
/// Streaming client for the saved AI profiles. OpenAI-compatible endpoints use
/// <c>/v1/chat/completions</c>, Anthropic profiles use <c>/v1/messages</c>.
/// Tokens are yielded as soon as the server sends them.
/// </summary>
public sealed class AiService
{
    private const string AnthropicVersion = "2023-06-01";

    private static readonly HttpClient Http = new()
    {
        Timeout = Timeout.InfiniteTimeSpan
    };

    private readonly SettingsService? _settings;

    public AiService()
    {
    }

    /// <summary>Legacy constructor kept for the single-provider call site.</summary>
    public AiService(SettingsService settings)
    {
        _settings = settings;
    }

    /// <summary>Builds the OpenAI-compatible chat-completions endpoint from a user supplied base URL.</summary>
    public static Uri BuildEndpoint(string baseUrl)
    {
        var raw = NormalizeBaseUrl(baseUrl);

        if (raw.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw, UriKind.Absolute);
        }

        if (raw.EndsWith("/v1", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw + "/chat/completions", UriKind.Absolute);
        }

        // Versioned bases such as https://host/api/v1/paid already carry the version segment.
        if (raw.Contains("/v1/", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw + "/chat/completions", UriKind.Absolute);
        }

        return new Uri(raw + "/v1/chat/completions", UriKind.Absolute);
    }

    /// <summary>Builds the Anthropic messages endpoint from a user supplied base URL.</summary>
    public static Uri BuildAnthropicEndpoint(string baseUrl)
    {
        var raw = NormalizeBaseUrl(baseUrl);

        if (raw.EndsWith("/messages", StringComparison.OrdinalIgnoreCase) &&
            raw.Contains("/v1/", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw, UriKind.Absolute);
        }

        if (raw.EndsWith("/v1", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw + "/messages", UriKind.Absolute);
        }

        return new Uri(raw + "/v1/messages", UriKind.Absolute);
    }

    /// <summary>Streams tokens through the active profile from the legacy settings instance.</summary>
    public IAsyncEnumerable<string> StreamChatAsync(
        IReadOnlyList<AiMessage> messages,
        CancellationToken cancellationToken = default)
    {
        var profile = _settings is null ? null : SettingsService.ResolveActiveProfile(_settings.Current);

        if (profile is null)
        {
            throw new AiServiceException("Add an AI profile in Settings first.");
        }

        return StreamChatAsync(profile, messages, cancellationToken);
    }

    /// <summary>
    /// Streams assistant tokens for the supplied conversation through one profile. Throws
    /// <see cref="AiServiceException"/> for configuration or transport problems.
    /// </summary>
    public async IAsyncEnumerable<string> StreamChatAsync(
        AiProfile profile,
        IReadOnlyList<AiMessage> messages,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        if (profile is null)
        {
            throw new AiServiceException("No AI profile is selected.");
        }

        if (string.IsNullOrWhiteSpace(profile.ApiKey))
        {
            throw new AiServiceException(
                "Add an API key for " + profile.Name + " in Settings first.");
        }

        if (messages.Count == 0)
        {
            yield break;
        }

        var endpoint = profile.Kind == AiProfileKind.Anthropic
            ? BuildAnthropicEndpoint(profile.BaseUrl)
            : BuildEndpoint(profile.BaseUrl);

        using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);

        if (profile.Kind == AiProfileKind.Anthropic)
        {
            request.Content = new StringContent(
                BuildAnthropicPayload(profile, messages), Encoding.UTF8, "application/json");
            request.Headers.TryAddWithoutValidation("x-api-key", profile.ApiKey.Trim());
            request.Headers.TryAddWithoutValidation("anthropic-version", AnthropicVersion);
        }
        else
        {
            request.Content = new StringContent(
                BuildOpenAiPayload(profile, messages), Encoding.UTF8, "application/json");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", profile.ApiKey.Trim());
        }

        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));

        HttpResponseMessage? response = null;
        try
        {
            response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
                .ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (HttpRequestException ex)
        {
            throw new AiServiceException("Could not reach the AI endpoint: " + ex.Message, ex);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
                throw new AiServiceException(
                    $"{profile.Name} returned {(int)response.StatusCode}: {Simplify(body)}");
            }

            Stream stream;
            try
            {
                stream = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
            }
            catch (HttpRequestException ex)
            {
                throw new AiServiceException("Could not read the AI response stream: " + ex.Message, ex);
            }

            using var reader = new StreamReader(stream, Encoding.UTF8);
            var anthropic = profile.Kind == AiProfileKind.Anthropic;

            while (true)
            {
                cancellationToken.ThrowIfCancellationRequested();

                string? line;
                try
                {
                    line = await reader.ReadLineAsync(cancellationToken).ConfigureAwait(false);
                }
                catch (IOException ex)
                {
                    throw new AiServiceException("The AI stream ended unexpectedly: " + ex.Message, ex);
                }

                if (line is null)
                {
                    break;
                }

                if (line.Length == 0 || line.StartsWith("event:", StringComparison.Ordinal) ||
                    line.StartsWith("id:", StringComparison.Ordinal) ||
                    line.StartsWith("retry:", StringComparison.Ordinal))
                {
                    continue;
                }

                if (!line.StartsWith("data:", StringComparison.Ordinal))
                {
                    continue;
                }

                var data = line[5..].Trim();

                if (data.Length == 0)
                {
                    continue;
                }

                if (data == "[DONE]")
                {
                    break;
                }

                if (anthropic)
                {
                    var (chunk, done, error) = ReadAnthropicChunk(data);

                    if (error is not null)
                    {
                        throw new AiServiceException(error);
                    }

                    if (done)
                    {
                        break;
                    }

                    if (!string.IsNullOrEmpty(chunk))
                    {
                        yield return chunk;
                    }

                    continue;
                }

                var token = TryReadToken(data);
                if (!string.IsNullOrEmpty(token))
                {
                    yield return token;
                }
            }
        }
    }

    private static string BuildOpenAiPayload(AiProfile profile, IReadOnlyList<AiMessage> messages)
    {
        var payload = new
        {
            model = string.IsNullOrWhiteSpace(profile.Model) ? AppSettings.DefaultModel : profile.Model,
            stream = true,
            temperature = 0.4,
            messages = messages.Select(message => new { role = message.Role, content = message.Content }).ToArray()
        };

        return JsonSerializer.Serialize(payload);
    }

    private static string BuildAnthropicPayload(AiProfile profile, IReadOnlyList<AiMessage> messages)
    {
        var system = string.Join(
            "\n\n",
            messages.Where(message => message.Role == "system").Select(message => message.Content));

        var conversation = messages
            .Where(message => message.Role != "system")
            .Select(message => new
            {
                role = message.Role == "assistant" ? "assistant" : "user",
                content = message.Content
            })
            .ToArray();

        var payload = new Dictionary<string, object?>
        {
            ["model"] = string.IsNullOrWhiteSpace(profile.Model) ? "claude-sonnet-4-5" : profile.Model,
            ["max_tokens"] = 2048,
            ["stream"] = true,
            ["messages"] = conversation
        };

        if (!string.IsNullOrWhiteSpace(system))
        {
            payload["system"] = system;
        }

        return JsonSerializer.Serialize(payload);
    }

    private static string NormalizeBaseUrl(string? baseUrl)
    {
        var raw = string.IsNullOrWhiteSpace(baseUrl) ? AppSettings.DefaultBaseUrl : baseUrl.Trim();

        if (!raw.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
            !raw.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            raw = "https://" + raw;
        }

        return raw.TrimEnd('/');
    }

    private static (string? Chunk, bool Done, string? Error) ReadAnthropicChunk(string data)
    {
        try
        {
            using var document = JsonDocument.Parse(data);
            var root = document.RootElement;

            if (!root.TryGetProperty("type", out var type) || type.ValueKind != JsonValueKind.String)
            {
                return (null, false, null);
            }

            switch (type.GetString())
            {
                case "content_block_delta":
                    if (root.TryGetProperty("delta", out var delta) &&
                        delta.TryGetProperty("text", out var text) &&
                        text.ValueKind == JsonValueKind.String)
                    {
                        return (text.GetString(), false, null);
                    }

                    return (null, false, null);

                case "message_stop":
                    return (null, true, null);

                case "error":
                    if (root.TryGetProperty("error", out var error) &&
                        error.TryGetProperty("message", out var message) &&
                        message.ValueKind == JsonValueKind.String)
                    {
                        return (null, false, message.GetString());
                    }

                    return (null, false, "The Claude endpoint reported an error.");

                default:
                    return (null, false, null);
            }
        }
        catch (JsonException)
        {
            return (null, false, null);
        }
    }

    private static string? TryReadToken(string data)
    {
        try
        {
            using var document = JsonDocument.Parse(data);
            var root = document.RootElement;

            if (!root.TryGetProperty("choices", out var choices) ||
                choices.ValueKind != JsonValueKind.Array ||
                choices.GetArrayLength() == 0)
            {
                return null;
            }

            var choice = choices[0];

            if (choice.TryGetProperty("delta", out var delta) &&
                delta.TryGetProperty("content", out var deltaContent) &&
                deltaContent.ValueKind == JsonValueKind.String)
            {
                return deltaContent.GetString();
            }

            if (choice.TryGetProperty("message", out var message) &&
                message.TryGetProperty("content", out var messageContent) &&
                messageContent.ValueKind == JsonValueKind.String)
            {
                return messageContent.GetString();
            }

            if (choice.TryGetProperty("text", out var text) && text.ValueKind == JsonValueKind.String)
            {
                return text.GetString();
            }

            return null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string Simplify(string body)
    {
        if (string.IsNullOrWhiteSpace(body))
        {
            return "no response body";
        }

        var trimmed = body.Trim();

        try
        {
            using var document = JsonDocument.Parse(trimmed);
            if (document.RootElement.TryGetProperty("error", out var error))
            {
                if (error.ValueKind == JsonValueKind.Object &&
                    error.TryGetProperty("message", out var message) &&
                    message.ValueKind == JsonValueKind.String)
                {
                    return message.GetString() ?? trimmed;
                }

                if (error.ValueKind == JsonValueKind.String)
                {
                    return error.GetString() ?? trimmed;
                }
            }
        }
        catch (JsonException)
        {
            // Fall through and return the raw body.
        }

        return trimmed.Length > 300 ? trimmed[..300] + "…" : trimmed;
    }
}
