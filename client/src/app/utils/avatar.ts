export interface AvatarOption {
  label: string;
  url: string;
}

const twemoji = (code: string): string =>
  `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${code}.svg`;

/** Ready-made profile pictures a user can pick without an upload. */
export const PROFILE_PRESETS: AvatarOption[] = [
  { label: 'Rose portrait', url: 'https://api.dicebear.com/9.x/notionists/svg?seed=Amara&backgroundColor=ffe4e6' },
  { label: 'Sunset portrait', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=Kiran&backgroundColor=ffedd5' },
  { label: 'Indigo portrait', url: 'https://api.dicebear.com/9.x/lorelei/svg?seed=Meera&backgroundColor=e0e7ff' },
  { label: 'Mint portrait', url: 'https://api.dicebear.com/9.x/personas/svg?seed=Rohan&backgroundColor=dcfce7' },
  { label: 'Amber portrait', url: 'https://api.dicebear.com/9.x/notionists/svg?seed=Zoya&backgroundColor=fef3c7' },
  { label: 'Blossom portrait', url: 'https://api.dicebear.com/9.x/thumbs/svg?seed=Arjun&backgroundColor=fce7f3' }
];

/** Clever animals used as avatars when a user has no picture. */
export const INTELLIGENT_ANIMALS: AvatarOption[] = [
  { label: 'Octopus', url: twemoji('1f419') },
  { label: 'Elephant', url: twemoji('1f418') },
  { label: 'Dolphin', url: twemoji('1f42c') },
  { label: 'Owl', url: twemoji('1f989') },
  { label: 'Eagle', url: twemoji('1f985') },
  { label: 'Gorilla', url: twemoji('1f98d') },
  { label: 'Fox', url: twemoji('1f98a') },
  { label: 'Wolf', url: twemoji('1f43a') },
  { label: 'Whale', url: twemoji('1f433') },
  { label: 'Bee', url: twemoji('1f41d') },
  { label: 'Ant', url: twemoji('1f41c') },
  { label: 'Squid', url: twemoji('1f991') }
];

/** The same person always gets the same animal. */
export function fallbackAnimalAvatar(seed?: string | null): string {
  const key = (seed || 'x-tracker').trim().toLowerCase() || 'x-tracker';
  let hash = 0;
  for (let index = 0; index < key.length; index++) {
    hash = (hash * 31 + key.charCodeAt(index)) | 0;
  }
  return INTELLIGENT_ANIMALS[Math.abs(hash) % INTELLIGENT_ANIMALS.length].url;
}

export function resolveAvatar(photoUrl?: string | null, seed?: string | null): string {
  const trimmed = photoUrl?.trim();
  return trimmed ? trimmed : fallbackAnimalAvatar(seed);
}

export function isValidPhotoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
