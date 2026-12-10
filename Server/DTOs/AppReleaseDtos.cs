namespace XTracker.Api.DTOs;

public sealed class AppReleaseDto
{
    public string VersionName { get; set; } = string.Empty;
    public int VersionCode { get; set; }
    public string ReleaseNotes { get; set; } = string.Empty;
    public string ApkDownloadUrl { get; set; } = string.Empty;
    public long ApkSizeBytes { get; set; }
    public string Sha256Checksum { get; set; } = string.Empty;
    public int MinimumSupportedVersionCode { get; set; }
    public bool IsMandatory { get; set; }
    public DateTimeOffset PublishedAt { get; set; }
}

public sealed class AppReleaseCheckDto
{
    public bool UpdateAvailable { get; set; }
    public bool IsMandatory { get; set; }
    public int CurrentVersionCode { get; set; }
    public AppReleaseDto? Latest { get; set; }
}
