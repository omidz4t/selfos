import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

/**
 * Vite `base` (import.meta.env.BASE_URL) ends with `/`.
 * TanStack Router `basepath` is the same without a trailing slash (omit at site root).
 * Required for GitHub Pages project sites (`/repo-name/…`).
 */
function routerBasepath(): string | undefined {
  const base = import.meta.env.BASE_URL
  if (!base || base === '/') return undefined
  return base.replace(/\/$/, '') || undefined
}

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    basepath: routerBasepath(),
    scrollRestoration: false,
    defaultPreload: false,
    defaultPendingComponent: () => null,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
