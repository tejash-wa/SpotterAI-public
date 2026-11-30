/**
 * Outbound links for the landing page. `null` renders a "coming soon"
 * placeholder instead of a dead link. Fill these in when the APK (Download),
 * repository (GitHub), and demo video tickets land.
 */
export const landingLinks: { apk: string | null; github: string | null; videoEmbed: string | null } = {
  apk: 'https://github.com/tejash-wa/SpotterAI-public/releases/download/v0.1.0/SpotterAI-0.1.0.apk',
  github: 'https://github.com/tejash-wa/SpotterAI-public',
  /** A privacy-friendly embed URL, e.g. https://www.youtube-nocookie.com/embed/<id>. */
  videoEmbed: null,
};

/** Route of the voice workout. */
export const appPath = '/app';
