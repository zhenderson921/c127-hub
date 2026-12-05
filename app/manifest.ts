import type { MetadataRoute } from 'next';

// What a phone needs to put the hub on its home screen and open it full
// screen, without the browser's bars. It opens on the Live tool; someone who
// is not signed in is sent to sign in first.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'C127 Hub',
    short_name: 'C127 Hub',
    description: 'Commission 127 families, churches and follow-up in one place.',
    id: '/live',
    start_url: '/live',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#262626',
    theme_color: '#262626',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Today', url: '/live/today' },
      { name: 'Follow-ups', url: '/live/experience' },
      { name: 'Families', url: '/live/families' },
      { name: 'Churches', url: '/live/churches' },
    ],
  };
}
