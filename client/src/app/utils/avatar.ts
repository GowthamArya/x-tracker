export interface AvatarOption {
  label: string;
  url: string;
}

export interface AvatarGroup {
  title: string;
  options: AvatarOption[];
}

const twemoji = (code: string): string =>
  `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${code}.svg`;

/** Ready-made profile icons a user can pick without an upload.
 *  Grouped in rows, like a streaming profile picker. */
export const AVATAR_GROUPS: AvatarGroup[] = [
  {
    title: 'The Originals',
    options: [
      { label: 'Aarav', url: '/assets/avatars/avatar-1.jpg' },
      { label: 'Maya', url: '/assets/avatars/avatar-4.jpg' },
      { label: 'Rohan', url: '/assets/avatars/avatar-5.jpg' },
      { label: 'Zoya', url: '/assets/avatars/avatar-6.jpg' }
    ]
  },
  {
    title: 'Wild Cards',
    options: [
      { label: 'Mochi', url: '/assets/avatars/avatar-2.jpg' },
      { label: 'Bolt', url: '/assets/avatars/avatar-3.jpg' },
      { label: 'Coco', url: '/assets/avatars/avatar-7.jpg' },
      { label: 'Nani', url: '/assets/avatars/avatar-8.jpg' }
    ]
  }
];

/** Flat list of all ready-made profile pictures. */
export const PROFILE_PRESETS: AvatarOption[] = AVATAR_GROUPS.reduce<AvatarOption[]>
  ((all, group) => [...all, ...group.options], []);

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
  const trimmed = value.trim();
  if (trimmed.startsWith('/assets/') && !trimmed.includes('..')) {
    return true;
  }

  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
