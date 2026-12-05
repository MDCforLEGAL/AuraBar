using System;
using System.Text;

namespace AuraBar.Models;

/// <summary>One text snippet captured by the in-memory clipboard history.</summary>
public sealed class ClipboardEntry
{
    private const int PreviewLength = 150;

    public ClipboardEntry(string text)
    {
        Text = text;
        CapturedAt = DateTime.Now;
    }

    public string Text { get; }

    public DateTime CapturedAt { get; }

    public string Preview => BuildPreview(Text);

    public string MetaText => Text.Length + " chars · " + CapturedAt.ToString("HH:mm:ss");

    private static string BuildPreview(string text)
    {
        var builder = new StringBuilder(Math.Min(text.Length, PreviewLength));
        var lastWasSpace = false;

        foreach (var character in text)
        {
            var normalized = char.IsWhiteSpace(character) ? ' ' : character;

            if (normalized == ' ')
            {
                if (lastWasSpace || builder.Length == 0)
                {
                    continue;
                }

                lastWasSpace = true;
            }
            else
            {
                lastWasSpace = false;
            }

            builder.Append(normalized);

            if (builder.Length >= PreviewLength)
            {
                return builder.ToString().TrimEnd() + "…";
            }
        }

        return builder.ToString().TrimEnd();
    }
}
