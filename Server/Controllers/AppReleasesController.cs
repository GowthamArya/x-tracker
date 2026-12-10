using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using XTracker.Api.DTOs;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/app/releases")]
public sealed class AppReleasesController : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private const string MetadataPath = "releases/android/releases.json";
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<AppReleasesController> _logger;

    public AppReleasesController(
        IWebHostEnvironment environment,
        ILogger<AppReleasesController> logger)
    {
        _environment = environment;
        _logger = logger;
    }

    [HttpGet("latest")]
    [AllowAnonymous]
    public async Task<ActionResult<AppReleaseDto>> Latest(
        CancellationToken cancellationToken)
    {
        var release = await ReadRelease(cancellationToken);
        if (release is null)
        {
            return NotFound(new { message = "No Android release is available." });
        }

        SetDownloadUrl(release);
        return Ok(release);
    }

    [HttpGet("download")]
    [AllowAnonymous]
    public async Task<IActionResult> DownloadLatest(
        CancellationToken cancellationToken)
    {
        var release = await ReadRelease(cancellationToken);
        if (release is null)
        {
            return NotFound(new { message = "No Android release is available." });
        }

        var path = Path.Combine(
            _environment.WebRootPath,
            "releases",
            "android",
            "x-tracker-latest.apk");
        if (!System.IO.File.Exists(path))
        {
            return NotFound(new { message = "The latest Android APK is unavailable." });
        }

        return PhysicalFile(
            path,
            "application/vnd.android.package-archive",
            $"x-tracker-{release.VersionName}.apk",
            enableRangeProcessing: true);
    }

    [HttpGet("check")]
    [AllowAnonymous]
    public async Task<ActionResult<AppReleaseCheckDto>> Check(
        [FromQuery] int versionCode,
        CancellationToken cancellationToken)
    {
        if (versionCode < 1)
        {
            return BadRequest(new { message = "versionCode must be a positive integer." });
        }

        var release = await ReadRelease(cancellationToken);
        if (release is null)
        {
            return NotFound(new { message = "No Android release is available." });
        }

        SetDownloadUrl(release);
        return Ok(new AppReleaseCheckDto
        {
            UpdateAvailable = release.VersionCode > versionCode,
            IsMandatory =
                release.IsMandatory &&
                versionCode < release.MinimumSupportedVersionCode,
            CurrentVersionCode = versionCode,
            Latest = release
        });
    }

    private async Task<AppReleaseDto?> ReadRelease(CancellationToken cancellationToken)
    {
        var path = Path.Combine(_environment.WebRootPath, MetadataPath);
        if (!System.IO.File.Exists(path))
        {
            return null;
        }

        try
        {
            await using var stream = System.IO.File.OpenRead(path);
            var release = await JsonSerializer.DeserializeAsync<AppReleaseDto>(
                stream,
                JsonOptions,
                cancellationToken);

            if (release is null ||
                release.VersionCode < 1 ||
                string.IsNullOrWhiteSpace(release.VersionName) ||
                string.IsNullOrWhiteSpace(release.ApkDownloadUrl) ||
                string.IsNullOrWhiteSpace(release.Sha256Checksum) ||
                release.ApkSizeBytes < 1 ||
                release.MinimumSupportedVersionCode < 1 ||
                release.MinimumSupportedVersionCode > release.VersionCode ||
                !IsSha256(release.Sha256Checksum))
            {
                throw new InvalidDataException("Android release metadata is incomplete.");
            }

            return release;
        }
        catch (Exception exception) when (
            exception is JsonException ||
            exception is InvalidDataException ||
            exception is IOException)
        {
            _logger.LogError(
                exception,
                "Android release metadata could not be read from {MetadataPath}.",
                path);
            throw;
        }
    }

    private void SetDownloadUrl(AppReleaseDto release)
    {
        release.ApkDownloadUrl = Url.ActionLink(nameof(DownloadLatest)) ?? release.ApkDownloadUrl;
    }

    private static bool IsSha256(string value)
    {
        return value.Length == 64 &&
            value.All(character =>
                character is >= '0' and <= '9' ||
                character is >= 'a' and <= 'f' ||
                character is >= 'A' and <= 'F');
    }
}
