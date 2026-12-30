/** Theme classes and ready-made covers for trips. */

export interface TripCoverPreset {
  label: string;
  url: string;
  theme: number;
}

/** Suggested cover art. Each preset has the same drawing and theme every time. */
export const TRIP_COVER_PRESETS: TripCoverPreset[] = [
  { label: 'Beach', url: '/assets/covers/beach.svg', theme: 0 },
  { label: 'Mountains', url: '/assets/covers/mountains.svg', theme: 1 },
  { label: 'Forest', url: '/assets/covers/forest.svg', theme: 2 },
  { label: 'Snow', url: '/assets/covers/snow.svg', theme: 3 },
  { label: 'Desert', url: '/assets/covers/desert.svg', theme: 4 },
  { label: 'City', url: '/assets/covers/city.svg', theme: 5 },
  { label: 'Sunset', url: '/assets/covers/sunset.svg', theme: 6 },
  { label: 'Party', url: '/assets/covers/party.svg', theme: 7 }
];

/** Keyword groups that pick a fitting theme from the trip title. */
const KEYWORD_THEMES: Array<{ keywords: RegExp; theme: number }> = [
  { keywords: /(beach|sea|ocean|goa|island|coast|pondy|andaman|kerala)/i, theme: 0 },
  { keywords: /(mountain|hill|trek|hike|manali|himachal|munnar|ooty)/i, theme: 1 },
  { keywords: /(forest|wild|jungle|safari|nature|tiger)/i, theme: 2 },
  { keywords: /(snow|ice|winter|kashmir|leh|ladakh|shimla)/i, theme: 3 },
  { keywords: /(desert|dune|rajasthan|jaisalmer|bikaner)/i, theme: 4 },
  { keywords: /(city|mumbai|delhi|bangalore|hyderabad|pune|office|work)/i, theme: 5 },
  { keywords: /(temple|pilgrim|yatra|tirupati|varanasi|spiritual|sunset|honeymoon)/i, theme: 6 },
  { keywords: /(family|friends|home|reunion|birthday|party|wedding|celebration)/i, theme: 7 }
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
  return Math.abs(hash) % TRIP_COVER_PRESETS.length;
}

export function tripThemeClass(title?: string | null): string {
  return `trip-theme-${tripThemeIndex(title)}`;
}

/** Cover art for a trip that has no image of its own. */
export function tripCoverFallback(title?: string | null): string {
  return TRIP_COVER_PRESETS[tripThemeIndex(title)]?.url ?? TRIP_COVER_PRESETS[0].url;
}
