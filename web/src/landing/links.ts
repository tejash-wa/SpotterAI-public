/**
 * Outbound links for the landing page. `null` renders a "coming soon"
 * placeholder instead of a dead link. Fill these in when the APK (Download),
 * repository (GitHub), and demo video tickets land.
 */
export const landingLinks: { apk: string | null; github: string | null; video: { url: string; thumbnail: string } | null } = {
  apk: 'https://github.com/tejash-wa/SpotterAI-public/releases/download/v0.1.0/SpotterAI-0.1.0.apk',
  github: 'https://github.com/tejash-wa/SpotterAI-public',
  /** The demo video opens on YouTube; the page shows its thumbnail with a play button. */
  video: { url: 'https://youtu.be/vjyPaRZJXmM', thumbnail: 'https://i.ytimg.com/vi/vjyPaRZJXmM/maxresdefault.jpg' },
};

/** Route of the app: the body figure with the voice coach. */
export const appPath = '/';
