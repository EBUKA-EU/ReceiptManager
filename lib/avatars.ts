// Preset avatar options used across the avatar upload UI and API validation.
// If you add or remove entries here, both the AvatarUpload component and the
// /api/account/avatar route automatically pick up the change.

export const PRESET_AVATARS = [
  { id: 'preset-1', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=alpha' },
  { id: 'preset-2', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=bravo' },
  { id: 'preset-3', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=charlie' },
  { id: 'preset-4', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=delta' },
  { id: 'preset-5', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=echo' },
  { id: 'preset-6', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=foxtrot' },
  { id: 'preset-7', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=golf' },
  { id: 'preset-8', url: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=hotel' },
] as const;

export const PRESET_AVATAR_URLS = new Set<string>(PRESET_AVATARS.map((p) => p.url));
