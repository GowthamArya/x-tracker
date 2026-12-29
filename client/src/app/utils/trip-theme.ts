/** Theme classes and ready-made covers for trips. */

export interface TripCoverPreset {
  label: string;
  url: string;
}

/** Suggested cover photos. Each URL gives the same photo every time. */
export const TRIP_COVER_PRESETS: TripCoverPreset[] = [
  { label: 'Beach', url: 'https://picsum.photos/seed/xtracker-beach/1200/700' },
  { label: 'Mountains', url: 'https://picsum.photos/seed/xtracker-mountain/1200/700' },
  { label: 'City', url: 'https://picsum.photos/seed/xtracker-city/1200/700' },
  { label: 'Road trip', url: 'https://picsum.photos/seed/xtracker-road/1200/700' },
  { label: 'Forest', url: 'https://picsum.photos/seed/xtracker-forest/1200/700' },
  { label: 'Sunset', url: 'https://picsum.photos/seed/xtracker-sunset/1200/700' },
  { label: 'Desert', url: 'https://picsum.photos/seed/xtracker-desert/1200/700' },
  { label: 'Snow', url: 'https://picsum.photos/seed/xtracker-snow/1200/700' }
];

/** Keyword groups that pick a fitting theme from the trip title. */
const KEYWORD_THEMES: Array<{ keywords: RegExp; theme: number }> = [
  { keywords: /(beach|sea|ocean|goa|island|coast|pondy|andaman|kerala)/i, theme: 1 },
  { keywords: /(mountain|hill|trek|hike|manali|himachal|munnar|ooty)/i, theme: 2 },
  { keywords: /(forest|wild|jungle|safari|nature|tiger)/i, theme: 4 },
  { keywords: /(snow|ice|winter|kashmir|leh|ladakh|shimla)/i, theme: 6 },
  { keywords: /(desert|dune|rajasthan|jaisalmer|bikaner)/i, theme: 5 },
  { keywords: /(city|mumbai|delhi|bangalore|hyderabad|pune|office|work)/i, theme: 3 },
  { keywords: /(temple|pilgrim|yatra|tirupati|varanasi|spiritual)/i, theme: 0 },
  { keywords: /(family|friends|home|reunion|birthday|party)/i, theme: 7 }
];

/** Same title always gives the same theme. */
export function tripThemeIndex(title?: string | null): number {
  const key = (title || '').trim();
  if (!key) return 0;

  for (const group of KEYWORD_THEMES) {
    if (group.keywords.test(key)) return group.theme;
  }

  let hash = 0;
  for (let index = 0; index < key.length; index++) {
    hash = (hash * 31 + key.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % 8;
}

export function tripThemeClass(title?: string | null): string {
  return `trip-theme-${tripThemeIndex(title)}`;
}
