import { registerSW } from 'virtual:pwa-register'

registerSW({
  immediate: true,
  onRegistered() {
    if (import.meta.env.DEV) {
      console.info('[PWA] service worker registered')
    }
  },
  onRegisterError(error: unknown) {
    if (import.meta.env.DEV) {
      console.warn('[PWA] registration failed', error)
    }
  },
})
