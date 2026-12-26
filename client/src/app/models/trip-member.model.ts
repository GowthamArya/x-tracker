export interface TripMember {
  id: number;
  userId?: number | null;
  name: string;
  email?: string | null;
  photoUrl?: string | null;
  joinedAt: string;
  isOwner: boolean;
}
