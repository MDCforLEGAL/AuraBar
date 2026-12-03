using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media.Imaging;

namespace AuraBar.Core;

/// <summary>
/// Captures the text currently selected in any application by backing up the clipboard,
/// synthesising Ctrl + C and restoring the original clipboard afterwards.
/// </summary>
public sealed class TextCaptureService
{
    private const int ClipboardRetries = 8;
    private const int ClipboardRetryDelayMs = 25;
    private const int PollIntervalMs = 35;
    private const int PollAttempts = 14;

    /// <summary>
    /// Returns the selected text of the foreground window, or an empty string when nothing
    /// was selected or the application does not expose its selection to the clipboard.
    /// The user's previous clipboard contents are always restored.
    /// </summary>
    public async Task<string> CaptureSelectedTextAsync()
    {
        var backup = BackupClipboard();
        var captured = string.Empty;

        try
        {
            // Alt is physically down while the Alt + Space hotkey fires; release it first so
            // the synthetic Ctrl + C is not interpreted as Ctrl + Alt + C.
            NativeMethods.ReleaseModifiers();
            await Task.Delay(30).ConfigureAwait(true);

            ClearClipboard();
            NativeMethods.SendCopyShortcut();

            for (var attempt = 0; attempt < PollAttempts; attempt++)
            {
                await Task.Delay(PollIntervalMs).ConfigureAwait(true);

                var text = TryReadClipboardText();
                if (!string.IsNullOrEmpty(text))
                {
                    captured = text;
                    break;
                }
            }
        }
        finally
        {
            RestoreClipboard(backup);
        }

        return captured;
    }

    private static IDataObject? BackupClipboard()
    {
        for (var attempt = 0; attempt < ClipboardRetries; attempt++)
        {
            try
            {
                if (Clipboard.ContainsText())
                {
                    return new DataObject(DataFormats.UnicodeText, Clipboard.GetText(TextDataFormat.UnicodeText));
                }

                if (Clipboard.ContainsFileDropList())
                {
                    var files = Clipboard.GetFileDropList();
                    var array = new string[files.Count];
                    files.CopyTo(array, 0);
                    return new DataObject(DataFormats.FileDrop, array);
                }

                if (Clipboard.ContainsImage())
                {
                    var image = Clipboard.GetImage();
                    if (image is BitmapSource source)
                    {
                        return new DataObject(DataFormats.Bitmap, source);
                    }
                }

                return null;
            }
            catch (COMException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
            catch (ExternalException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
        }

        return null;
    }

    private static void RestoreClipboard(IDataObject? backup)
    {
        if (backup is null)
        {
            ClearClipboard();
            return;
        }

        for (var attempt = 0; attempt < ClipboardRetries; attempt++)
        {
            try
            {
                Clipboard.SetDataObject(backup, true);
                return;
            }
            catch (COMException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
            catch (ExternalException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
        }
    }

    private static void ClearClipboard()
    {
        for (var attempt = 0; attempt < ClipboardRetries; attempt++)
        {
            try
            {
                Clipboard.Clear();
                return;
            }
            catch (COMException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
            catch (ExternalException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
        }
    }

    private static string? TryReadClipboardText()
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            try
            {
                return Clipboard.ContainsText() ? Clipboard.GetText() : null;
            }
            catch (COMException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
            catch (ExternalException)
            {
                Thread.Sleep(ClipboardRetryDelayMs);
            }
        }

        return null;
    }
}
