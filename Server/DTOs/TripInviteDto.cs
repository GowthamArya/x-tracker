namespace XTracker.Api.DTOs;

public class TripInviteDto
{
    public int Id { get; set; }

    public int TripId { get; set; }

    public string Token { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; }

    public DateTime? ExpiresAt { get; set; }

    public bool IsActive { get; set; }

    // Optional, non-sensitive trip information for invite previews
    public string? TripName { get; set; }

    public bool IsCurrentUserMember { get; set; }

    public List<TripInviteGuestDto> GuestOptions { get; set; } = [];
}

public sealed class TripInviteGuestDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Email { get; set; }
}

public sealed class TripInviteJoinRequestDto
{
    public int? GuestMemberId { get; set; }
}
