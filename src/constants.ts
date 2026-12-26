import type { SupportedLang } from '../types.ts';

export const VOXA_LOGO_URL =
  '/assets/aistudio/Ic_ne_VOXA_n_on_avec_couronne_et_globe_214ba4ff.png';

export const FOUNDER_AVATAR_URL =
  '/src/assets/images/avatar_founder_exec_1798224384261.jpg';

export const REEL_PARIS_URL =
  '/src/assets/images/reel_paris_night_1798224382715.jpg';

export const REEL_DAKAR_URL =
  '/src/assets/images/reel_dakar_coast_1798224382666.jpg';

export const FEED_STUDIO_URL =
  '/src/assets/images/feed_creator_studio_1798224383050.jpg';

export const FEED_ARENA_URL =
  '/src/assets/images/feed_live_arena_1798224383637.jpg';

export const FEED_CAFE_URL =
  '/src/assets/images/feed_night_cafe_1798224384812.jpg';

export const VOXA_CREATOR_TAGLINE =
  'VOXA — Créé et fondé par Mamadou Barry';

export const VOXA_OFFICIAL_PROOF =
  'Application conçue, fondée et développée par Mamadou Barry — Propriété exclusive';

export const TRANSLATION_LANGUAGES: Array<{
  code: SupportedLang;
  label: string;
  short: string;
}> = [
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'ar', label: 'العربية', short: 'AR' },
  { code: 'pt', label: 'Português', short: 'PT' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
];

export const REACTION_EMOJIS = ['❤️', '😂', '🔥', '👏', '😮', '👍'];

export const EPHEMERAL_OPTIONS = [
  { label: 'Désactivé', seconds: 0 },
  { label: '15 sec', seconds: 15 },
  { label: '1 min', seconds: 60 },
  { label: '24 heures', seconds: 86400 },
];

export const WATCH_TOGETHER_PROGRAMS = [
  {
    id: 'voxa-keynote',
    title: 'Keynote VOXA · Vision Mondiale',
    subtitle: 'Présentation visuelle en direct · 03:20',
    poster: FEED_ARENA_URL,
    durationSec: 200,
    accentA: '#00B8FF',
    accentB: '#F5B82E',
  },
  {
    id: 'paris-midnight',
    title: 'Nuit sur la Seine · Paris 4K',
    subtitle: 'Session ambiance urbaine · 02:45',
    poster: REEL_PARIS_URL,
    durationSec: 165,
    accentA: '#1D6BFF',
    accentB: '#38BDF8',
  },
  {
    id: 'dakar-horizon',
    title: 'Horizon Atlantique · Dakar Live',
    subtitle: 'Crépuscule côtier & musique · 04:10',
    poster: REEL_DAKAR_URL,
    durationSec: 250,
    accentA: '#F5B82E',
    accentB: '#00B8FF',
  },
  {
    id: 'studio-session',
    title: 'Studio Nocturne · Behind the Beat',
    subtitle: 'Production audio en direct · 03:00',
    poster: FEED_STUDIO_URL,
    durationSec: 180,
    accentA: '#0EA5E9',
    accentB: '#1D6BFF',
  },
];

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const sec = Math.max(0, Math.floor(diffMs / 1000));
  if (sec < 60) return "À l'instant";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} j`;
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
