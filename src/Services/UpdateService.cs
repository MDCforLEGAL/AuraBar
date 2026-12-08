using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace AuraBar.Services;

/// <summary>Outcome of a GitHub release lookup.</summary>
public enum UpdateCheckStatus
{
    UpdateAvailable,
    UpToDate,
    Failed
}

/// <summary>Release metadata resolved from the GitHub Releases API.</summary>
public sealed class UpdateInfo
{
    /// <summary>Four-part version parsed from the release tag (for example 1.0.1.0).</summary>
    public Version Version { get; init; } = new(1, 0, 0, 0);

    /// <summary>Normalised tag shown in the UI, for example "v1.0.1".</summary>
    public string TagName { get; init; } = string.Empty;

    /// <summary>Direct download URL of the release executable, empty when the asset is missing.</summary>
    public string DownloadUrl { get; init; } = string.Empty;

    /// <summary>Browser URL of the GitHub release page.</summary>
    public string ReleaseUrl { get; init; } = string.Empty;
}

/// <summary>Result of <see cref="UpdateService.CheckForUpdatesAsync"/>; never throws for expected failures.</summary>
public sealed class UpdateCheckResult
{
    private UpdateCheckResult(UpdateCheckStatus status, UpdateInfo? update, string message)
    {
        Status = status;
        Update = update;
        Message = message;
    }

    public UpdateCheckStatus Status { get; }

    public UpdateInfo? Update { get; }

    public string Message { get; }

    public static UpdateCheckResult Available(UpdateInfo update, string message) =>
        new(UpdateCheckStatus.UpdateAvailable, update, message);

    public static UpdateCheckResult UpToDate(string message) =>
        new(UpdateCheckStatus.UpToDate, null, message);

    public static UpdateCheckResult Failure(string message) =>
        new(UpdateCheckStatus.Failed, null, message);
}

/// <summary>
/// Checks the public GitHub Releases feed for a newer AuraBar build, downloads the release
/// executable into %TEMP% and replaces the running binary through a detached PowerShell helper
/// (with a CMD copy as a last resort). The repository is resolved from assembly metadata or
/// the git remote so a fork or a renamed account keeps working without a code change.
/// </summary>
public sealed class UpdateService
{
    public const string AssetFileName = "AuraBar-win-x64.exe";
    public const string ProcessFileName = "AuraBar.exe";

    private const string FallbackOwner = "MDCforLEGAL";
    private const string FallbackName = "AuraBar";

    private const string InstallerScript = """
param([string]$Source, [string]$Target, [int]$ProcessId)

$ErrorActionPreference = 'SilentlyContinue'

# Wait for the running AuraBar to exit so its image is no longer locked.
for ($i = 0; $i -lt 240; $i++) {
    $running = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
    if (-not $running) { break }
    Start-Sleep -Milliseconds 250
}

$copied = $false
for ($attempt = 0; $attempt -lt 80; $attempt++) {
    try {
        Copy-Item -LiteralPath $Source -Destination $Target -Force -ErrorAction Stop
        $copied = $true
        break
    }
    catch {
        Start-Sleep -Milliseconds 400
    }
}

if (-not $copied) {
    # CMD fallback: copy.exe can succeed where Copy-Item is refused by a lingering lock.
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        $null = cmd.exe /c "copy /Y `"$Source`" `"$Target`" >nul 2>&1"
        if ($LASTEXITCODE -eq 0) { $copied = $true; break }
        Start-Sleep -Milliseconds 500
    }
}

if ($copied) {
    Start-Process -FilePath $Target -WorkingDirectory (Split-Path -Parent $Target)
}

Remove-Item -LiteralPath $Source -Force
Remove-Item -LiteralPath $PSCommandPath -Force
""";

    private static readonly HttpClient Client = CreateClient();
    private static readonly Version Current = ReadCurrentVersion();

    private readonly string _owner;
    private readonly string _repo;

    public UpdateService()
    {
        (_owner, _repo) = ResolveRepository();
    }

    /// <summary>Version of the running assembly, normalised to four parts.</summary>
    public static Version CurrentVersion => Current;

    /// <summary>Running version formatted without the revision, for example "1.0.0".</summary>
    public static string CurrentVersionText => Current.ToString(3);

    /// <summary>Resolved upgrade repository owner.</summary>
    public string RepositoryOwner => _owner;

    /// <summary>Resolved upgrade repository name.</summary>
    public string RepositoryName => _repo;

    /// <summary>Public URL of the repository the updater is bound to.</summary>
    public string RepositoryUrl => "https://github.com/" + _owner + "/" + _repo;

    private string LatestReleaseApiUrl =>
        "https://api.github.com/repos/" + _owner + "/" + _repo + "/releases/latest";

    /// <summary>Queries the latest GitHub release and compares its tag with the running version.</summary>
    public async Task<UpdateCheckResult> CheckForUpdatesAsync(CancellationToken cancellationToken)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, LatestReleaseApiUrl);
            using var response = await Client
                .SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
                .ConfigureAwait(false);

            var statusCode = (int)response.StatusCode;

            if (statusCode is 403 or 429)
            {
                var remaining = response.Headers.TryGetValues("X-RateLimit-Remaining", out var values)
                    ? values.FirstOrDefault()
                    : null;

                return remaining == "0"
                    ? UpdateCheckResult.Failure("GitHub's API rate limit was reached. Try again in a few minutes.")
                    : UpdateCheckResult.Failure("GitHub refused the request (HTTP " + statusCode + ").");
            }

            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                return UpdateCheckResult.Failure("No published releases were found yet.");
            }

            if (!response.IsSuccessStatusCode)
            {
                return UpdateCheckResult.Failure("GitHub returned HTTP " + statusCode + ".");
            }

            var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
            var info = ParseRelease(json);

            if (info is null)
            {
                return UpdateCheckResult.Failure("The latest GitHub release could not be read.");
            }

            if (info.Version <= Current)
            {
                return UpdateCheckResult.UpToDate("You're up to date!");
            }

            if (string.IsNullOrWhiteSpace(info.DownloadUrl))
            {
                return UpdateCheckResult.Failure("The latest release does not include " + AssetFileName + ".");
            }

            return UpdateCheckResult.Available(info, "Update available — " + info.TagName);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            return UpdateCheckResult.Failure("The update check timed out.");
        }
        catch (HttpRequestException)
        {
            return UpdateCheckResult.Failure("Could not reach GitHub. Check your internet connection.");
        }
        catch (JsonException)
        {
            return UpdateCheckResult.Failure("GitHub returned an unexpected response.");
        }
        catch (Exception ex)
        {
            return UpdateCheckResult.Failure("Update check failed: " + ex.Message);
        }
    }

    /// <summary>Downloads the release executable into a unique file in %TEMP%.</summary>
    /// <returns>The full path of the downloaded file.</returns>
    public async Task<string> DownloadUpdateAsync(
        UpdateInfo update,
        IProgress<double>? progress,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(update.DownloadUrl))
        {
            throw new InvalidOperationException("The release does not expose a downloadable executable.");
        }

        var destination = Path.Combine(
            Path.GetTempPath(),
            "AuraBar_update_" + Guid.NewGuid().ToString("N")[..8] + ".exe");

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, update.DownloadUrl);
            using var response = await Client
                .SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
                .ConfigureAwait(false);

            response.EnsureSuccessStatusCode();

            var totalBytes = response.Content.Headers.ContentLength;
            var buffer = new byte[81920];
            long receivedBytes = 0;

            await using (var source = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false))
            await using (var target = new FileStream(
                             destination,
                             FileMode.Create,
                             FileAccess.Write,
                             FileShare.None,
                             buffer.Length,
                             useAsync: true))
            {
                int read;
                while ((read = await source.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) > 0)
                {
                    await target.WriteAsync(buffer.AsMemory(0, read), cancellationToken).ConfigureAwait(false);
                    receivedBytes += read;

                    if (totalBytes is > 0)
                    {
                        progress?.Report((double)receivedBytes / totalBytes.Value);
                    }
                }
            }

            if (receivedBytes < 4096)
            {
                throw new IOException("The downloaded update looks incomplete.");
            }

            // A PE image starts with "MZ"; this catches an HTML error page saved as .exe.
            await using (var check = File.OpenRead(destination))
            {
                var header = new byte[2];
                var read = await check.ReadAsync(header, cancellationToken).ConfigureAwait(false);

                if (read < 2 || header[0] != (byte)'M' || header[1] != (byte)'Z')
                {
                    throw new InvalidDataException("The downloaded file is not a Windows executable.");
                }
            }

            return destination;
        }
        catch
        {
            TryDelete(destination);
            throw;
        }
    }

    /// <summary>
    /// Starts a hidden, detached helper that waits for AuraBar to exit, swaps the executable,
    /// relaunches it and deletes itself. The caller should shut the application down afterwards.
    /// </summary>
    public void LaunchInstaller(string downloadedPath)
    {
        if (!File.Exists(downloadedPath))
        {
            throw new FileNotFoundException("The downloaded update file is missing.", downloadedPath);
        }

        var target = ResolveCurrentExecutable();

        if (target is null)
        {
            throw new InvalidOperationException(
                "Automatic installation requires the published " + ProcessFileName + " build.");
        }

        var scriptPath = Path.Combine(Path.GetTempPath(), "AuraBar_update.ps1");
        File.WriteAllText(scriptPath, InstallerScript, new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));

        var startInfo = new ProcessStartInfo
        {
            FileName = "powershell.exe",
            Arguments =
                "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" +
                scriptPath + "\" -Source \"" + downloadedPath + "\" -Target \"" + target +
                "\" -ProcessId " + Environment.ProcessId,
            UseShellExecute = false,
            CreateNoWindow = true,
            WorkingDirectory = Path.GetTempPath()
        };

        if (Process.Start(startInfo) is null)
        {
            throw new InvalidOperationException("The update helper could not be started.");
        }
    }

    private static HttpClient CreateClient()
    {
        var client = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd(
            "AuraBar-Updater/" + CurrentVersionText + " (+" + ResolveRepositoryUrl() + ")");
        client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        client.DefaultRequestHeaders.Add("X-GitHub-Api-Version", "2022-11-28");
        return client;
    }

    private static Version ReadCurrentVersion()
    {
        var version = typeof(UpdateService).Assembly.GetName().Version;
        return Normalize(version ?? new Version(1, 0, 0, 0));
    }

    private static Version Normalize(Version version) =>
        new(version.Major, version.Minor, Math.Max(version.Build, 0), Math.Max(version.Revision, 0));

    private static UpdateInfo? ParseRelease(string json)
    {
        using var document = JsonDocument.Parse(json);

        var root = document.RootElement;

        if (root.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        var tag = ReadString(root, "tag_name");
        var version = ParseTagVersion(tag);

        if (version is null)
        {
            return null;
        }

        var downloadUrl = string.Empty;

        if (root.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
        {
            foreach (var asset in assets.EnumerateArray())
            {
                if (asset.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                var name = ReadString(asset, "name");
                var url = ReadString(asset, "browser_download_url");

                if (string.IsNullOrWhiteSpace(url))
                {
                    continue;
                }

                if (name.Equals(AssetFileName, StringComparison.OrdinalIgnoreCase))
                {
                    downloadUrl = url;
                    break;
                }

                if (downloadUrl.Length == 0 && name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                {
                    downloadUrl = url;
                }
            }
        }

        var displayTag = tag.Trim();

        if (!displayTag.StartsWith('v') && !displayTag.StartsWith('V'))
        {
            displayTag = "v" + version.ToString(3);
        }

        return new UpdateInfo
        {
            Version = version,
            TagName = displayTag,
            DownloadUrl = downloadUrl,
            ReleaseUrl = ReadString(root, "html_url")
        };
    }

    private static Version? ParseTagVersion(string tag)
    {
        var text = tag.Trim();

        if (text.StartsWith('v') || text.StartsWith('V'))
        {
            text = text[1..];
        }

        var suffixIndex = text.IndexOfAny(['-', '+']);

        if (suffixIndex >= 0)
        {
            text = text[..suffixIndex];
        }

        if (!Version.TryParse(text, out var parsed))
        {
            return null;
        }

        return Normalize(parsed);
    }

    private static string ReadString(JsonElement element, string propertyName) =>
        element.TryGetProperty(propertyName, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() ?? string.Empty
            : string.Empty;

    /// <summary>
    /// Resolves owner/name from, in order: assembly metadata (RepositoryUrl), an environment
    /// override, the nearest .git/config remote, then the built-in fallback. This keeps forks
    /// and renamed accounts working without touching code.
    /// </summary>
    private static (string Owner, string Name) ResolveRepository()
    {
        foreach (var attribute in typeof(UpdateService).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>())
        {
            if (attribute.Key is "RepositoryUrl" or "GitHubRepository" &&
                TryParseGitHubUrl(attribute.Value, out var owner, out var name))
            {
                return (owner, name);
            }
        }

        var overrideUrl = Environment.GetEnvironmentVariable("AURABAR_REPOSITORY_URL");

        if (TryParseGitHubUrl(overrideUrl, out var envOwner, out var envName))
        {
            return (envOwner, envName);
        }

        var fromGit = TryReadGitRemote();

        if (fromGit is { } remote)
        {
            return remote;
        }

        return (FallbackOwner, FallbackName);
    }

    private static string ResolveRepositoryUrl()
    {
        var (owner, name) = ResolveRepository();
        return "https://github.com/" + owner + "/" + name;
    }

    private static bool TryParseGitHubUrl(string? url, out string owner, out string name)
    {
        owner = string.Empty;
        name = string.Empty;

        if (string.IsNullOrWhiteSpace(url))
        {
            return false;
        }

        var match = Regex.Match(
            url,
            @"github\.com[/:]([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/?#]|$)",
            RegexOptions.IgnoreCase);

        if (!match.Success)
        {
            return false;
        }

        owner = match.Groups[1].Value;
        name = match.Groups[2].Value;
        return owner.Length > 0 && name.Length > 0;
    }

    private static (string Owner, string Name)? TryReadGitRemote()
    {
        try
        {
            var directory = new DirectoryInfo(AppContext.BaseDirectory);

            for (var depth = 0; depth < 6 && directory is not null; depth++)
            {
                var configPath = Path.Combine(directory.FullName, ".git", "config");

                if (File.Exists(configPath))
                {
                    var text = File.ReadAllText(configPath);
                    var match = Regex.Match(
                        text,
                        @"\[remote ""origin""\][^\[]*?url\s*=\s*(\S+)",
                        RegexOptions.Singleline | RegexOptions.IgnoreCase);

                    if (match.Success && TryParseGitHubUrl(match.Groups[1].Value, out var owner, out var name))
                    {
                        return (owner, name);
                    }
                }

                directory = directory.Parent;
            }
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar could not read the git remote: " + ex.Message);
        }

        return null;
    }

    private static string? ResolveCurrentExecutable()
    {
        var processPath = Environment.ProcessPath;

        if (!string.IsNullOrWhiteSpace(processPath) &&
            Path.GetFileName(processPath).Equals(ProcessFileName, StringComparison.OrdinalIgnoreCase) &&
            File.Exists(processPath))
        {
            return processPath;
        }

        var fallback = Path.Combine(AppContext.BaseDirectory, ProcessFileName);
        return File.Exists(fallback) ? fallback : null;
    }

    private static void TryDelete(string path)
    {
        try
        {
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
        catch (Exception)
        {
            // A partial download left in %TEMP% is harmless and overwritten on the next attempt.
        }
    }
}
