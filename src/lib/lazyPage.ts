import { lazy, type ComponentType } from 'react'

const RELOADED_KEY = 'tradeflow-page-reload'

/**
 * Loads a page only when it's first opened. If a new version went live since this tab was opened,
 * the old page files are gone — reload once to pick up the new ones instead of showing a crash.
 */
export function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  return lazy(async () => {
    try {
      const page = await load()
      sessionStorage.removeItem(RELOADED_KEY)
      return page
    } catch (error) {
      if (navigator.onLine && !sessionStorage.getItem(RELOADED_KEY)) {
        sessionStorage.setItem(RELOADED_KEY, '1')
        window.location.reload()
        return new Promise<never>(() => {})
      }
      throw error
    }
  })
}
