export interface TripMember {
  id: number;
  userId?: number | null;
  name: string;
  email?: string | null;
  photoUrl?: string | null;
  joinedAt: string;
  isOwner: boolean;
}

/** A person from one of my other trips, offered when a new trip is made. */
export interface MemberSuggestion {
  userId?: number | null;
  name: string;
  email?: string | null;
  photoUrl?: string | null;
}
