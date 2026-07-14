import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

type SidebarPanelId =
  | 'main'
  | 'dns-manager'
  | 'linode-manager'
  | 'arvan-manager'
  | 'project-manager'

const panelMotion: Record<
  SidebarPanelId,
  { initial: { opacity: number; x: number }; exit: { opacity: number; x: number } }
> = {
  main: {
    initial: { opacity: 0, x: -18 },
    exit: { opacity: 0, x: -18 },
  },
  'dns-manager': {
    initial: { opacity: 0, x: 18 },
    exit: { opacity: 0, x: 18 },
  },
  'linode-manager': {
    initial: { opacity: 0, x: 18 },
    exit: { opacity: 0, x: 18 },
  },
  'arvan-manager': {
    initial: { opacity: 0, x: 18 },
    exit: { opacity: 0, x: 18 },
  },
  'project-manager': {
    initial: { opacity: 0, x: 18 },
    exit: { opacity: 0, x: 18 },
  },
}

type SidebarPanelTransitionProps = {
  panel: SidebarPanelId
  children: React.ReactNode
}

export function SidebarPanelTransition({
  panel,
  children,
}: SidebarPanelTransitionProps) {
  const reduceMotion = useReducedMotion()
  const motionState = panelMotion[panel]

  return (
    <div className="relative min-h-0 w-full overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={panel}
          initial={reduceMotion ? false : motionState.initial}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? undefined : motionState.exit}
          transition={{
            duration: reduceMotion ? 0 : 0.24,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="flex w-full flex-col"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}