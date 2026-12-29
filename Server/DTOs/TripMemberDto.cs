namespace XTracker.Api.DTOs;

public class TripMemberDto
{
    public int Id { get; set; }

    public int? UserId { get; set; }

    public string Name { get; set; } = string.Empty;

    public string? Email { get; set; }

    public string? PhotoUrl { get; set; }

    public DateTime JoinedAt { get; set; }

    public bool IsOwner { get; set; }
}

/// <summary>A person from one of my other trips, offered when a new trip is made.</summary>
public class MemberSuggestionDto
{
    public int? UserId { get; set; }

    public string Name { get; set; } = string.Empty;

    public string? Email { get; set; }

    public string? PhotoUrl { get; set; }
}
