import * as React from 'react'
import { useRouterState } from '@tanstack/react-router'

function resetScrollPosition() {
  window.scrollTo(0, 0)

  const main = document.querySelector<HTMLElement>('[data-slot="sidebar-inset"]')
  if (main) {
    main.scrollTop = 0
  }

  document.querySelectorAll<HTMLElement>('[data-slot="sidebar-inset"] *').forEach(
    (element) => {
      const style = window.getComputedStyle(element)
      if (
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        element.scrollTop > 0
      ) {
        element.scrollTop = 0
      }
    },
  )
}

function resetModalSideEffects() {
  document.body.style.removeProperty('pointer-events')
  document.body.style.removeProperty('overflow')
  document.body.removeAttribute('data-scroll-locked')
}

export function useRouteChange() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  React.useLayoutEffect(() => {
    resetScrollPosition()
    resetModalSideEffects()
  }, [pathname])

  return pathname
}