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
/// Minimal streaming client for OpenAI/DeepSeek compatible chat completions APIs.
/// Tokens are yielded as soon as the server sends them.
/// </summary>
public sealed class AiService
{
    private static readonly HttpClient Http = new()
    {
        Timeout = Timeout.InfiniteTimeSpan
    };

    private readonly SettingsService _settings;

    public AiService(SettingsService settings)
    {
        _settings = settings;
    }

    /// <summary>Builds the chat-completions endpoint from a user supplied base URL.</summary>
    public static Uri BuildEndpoint(string baseUrl)
    {
        var raw = string.IsNullOrWhiteSpace(baseUrl) ? AppSettings.DefaultBaseUrl : baseUrl.Trim();

        if (!raw.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
            !raw.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            raw = "https://" + raw;
        }

        raw = raw.TrimEnd('/');

        if (raw.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw, UriKind.Absolute);
        }

        if (raw.EndsWith("/v1", StringComparison.OrdinalIgnoreCase))
        {
            return new Uri(raw + "/chat/completions", UriKind.Absolute);
        }

        return new Uri(raw + "/v1/chat/completions", UriKind.Absolute);
    }

    /// <summary>
    /// Streams assistant tokens for the supplied conversation. Throws
    /// <see cref="AiServiceException"/> for configuration or transport problems.
    /// </summary>
    public async IAsyncEnumerable<string> StreamChatAsync(
        IReadOnlyList<AiMessage> messages,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var settings = _settings.Current;

        if (string.IsNullOrWhiteSpace(settings.ApiKey))
        {
            throw new AiServiceException("Add your API key in Settings first.");
        }

        if (messages.Count == 0)
        {
            yield break;
        }

        var payload = new
        {
            model = string.IsNullOrWhiteSpace(settings.Model) ? AppSettings.DefaultModel : settings.Model,
            stream = true,
            temperature = 0.4,
            messages = messages.Select(message => new { role = message.Role, content = message.Content }).ToArray()
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, BuildEndpoint(settings.BaseUrl))
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };

        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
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
                throw new AiServiceException($"AI endpoint returned {(int)response.StatusCode}: {Simplify(body)}");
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

                if (line.Length == 0 || !line.StartsWith("data:", StringComparison.Ordinal))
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

                var token = TryReadToken(data);
                if (!string.IsNullOrEmpty(token))
                {
                    yield return token;
                }
            }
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
