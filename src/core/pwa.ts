/** Registers the offline service worker (production builds only). */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('[pwa] service worker registration failed', e));
  });
}
