import { MemberSuggestion } from '../models/trip-member.model';

/** One stable key per person, so the same person appears only once in a list. */
export function memberSuggestionKey(member: MemberSuggestion): string {
  if (member.userId != null) {
    return `user:${member.userId}`;
  }

  const email = (member.email ?? '').trim().toLowerCase();
  if (email) {
    return `email:${email}`;
  }

  return `name:${(member.name ?? '').trim().toLowerCase()}`;
}

/** Keeps the first entry for each person. */
export function uniqueMemberSuggestions(members: MemberSuggestion[]): MemberSuggestion[] {
  const seen = new Set<string>();
  const result: MemberSuggestion[] = [];

  for (const member of members ?? []) {
    if (!member || !member.name) {
      continue;
    }

    const key = memberSuggestionKey(member);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(member);
  }

  return result;
}

/**
 * App users only, each person once, without the users in `excludeUserIds`.
 * Guests have no user id and are left out.
 */
export function appUserSuggestions(members: MemberSuggestion[], excludeUserIds: number[] = []): MemberSuggestion[] {
  const excluded = new Set(excludeUserIds);

  return uniqueMemberSuggestions(members).filter(
    member => member.userId != null && !excluded.has(member.userId)
  );
}
