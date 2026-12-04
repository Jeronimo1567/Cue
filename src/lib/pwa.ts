import { registerSW } from 'virtual:pwa-register'

// Keep the installed app up to date. With registerType "autoUpdate" the page
// reloads itself as soon as a new version takes over. Installed iPhone/iPad
// apps are often resumed rather than reopened, so also check whenever the app
// comes back to the foreground.
export function setupUpdates() {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })
}
