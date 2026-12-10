using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace XTracker.Api.Services;

public sealed class NativeAuthCodeStore
{
    private static readonly TimeSpan CodeLifetime = TimeSpan.FromMinutes(2);
    private readonly ConcurrentDictionary<string, Entry> _codes = new();

    public string Create(int userId)
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var item in _codes)
        {
            if (item.Value.ExpiresAt <= now)
            {
                _codes.TryRemove(item.Key, out _);
            }
        }

        var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        _codes[code] = new Entry(userId, now.Add(CodeLifetime));
        return code;
    }

    public bool TryConsume(string code, out int userId)
    {
        if (_codes.TryRemove(code, out var entry) && entry.ExpiresAt > DateTimeOffset.UtcNow)
        {
            userId = entry.UserId;
            return true;
        }

        userId = default;
        return false;
    }

    public static bool IsNativeCallback(string returnUrl)
    {
        return Uri.TryCreate(returnUrl, UriKind.Absolute, out var uri) &&
            uri.Scheme == "com.gowthamarya.xtracker" &&
            uri.Host == "oauth" &&
            uri.AbsolutePath == "/callback" &&
            string.IsNullOrEmpty(uri.Query) &&
            string.IsNullOrEmpty(uri.Fragment);
    }

    private sealed record Entry(int UserId, DateTimeOffset ExpiresAt);
}