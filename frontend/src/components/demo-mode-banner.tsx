import { IconCpu, IconDatabase, IconRefresh, IconTrash } from '@tabler/icons-react'

import { isDemoMode, isWasmDemoMode } from '@/lib/backend-config'
import { clearAllDemoData, DEMO_SEED_VERSION, setMeta } from '@/demo/db'
import { resetDemoData } from '@/demo/seed'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

async function reseedDemo(): Promise<void> {
  if (isWasmDemoMode()) {
    const { wasmResetAndSeed } = await import('@/demo/wasm-bridge')
    await wasmResetAndSeed()
  } else {
    await resetDemoData()
  }
  window.location.reload()
}

/** Wipe local demo data without re-seeding. */
async function clearDemo(): Promise<void> {
  if (isWasmDemoMode()) {
    const { wasmClearStore } = await import('@/demo/wasm-bridge')
    await wasmClearStore()
  } else {
    await clearAllDemoData()
    // Block auto-reseed until user hits Reseed
    await setMeta('seedVersion', DEMO_SEED_VERSION)
  }
  window.location.reload()
}

export function DemoModeBanner({ className }: { className?: string }) {
  if (!isDemoMode()) {
    return null
  }

  const wasm = isWasmDemoMode()
  const Icon = wasm ? IconCpu : IconDatabase

  return (
    <div
      role="status"
      className={cn(
        'flex h-8 shrink-0 items-center justify-between gap-2 border-b border-teal-500/25 bg-teal-500/10 px-3 text-xs text-teal-950 dark:text-teal-100',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <Icon className="size-3.5 shrink-0 opacity-80" stroke={1.75} />
        <span className="truncate font-medium tabular-nums">
          {wasm ? 'Demo · WASM' : 'Demo'}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-6 gap-1 border-teal-500/30 bg-background/60 px-2 text-[11px]"
          title="Reseed demo data"
          onClick={() => {
            void reseedDemo()
          }}
        >
          <IconRefresh className="size-3" stroke={1.75} />
          Reseed
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-6 gap-1 border-teal-500/30 bg-background/60 px-2 text-[11px] text-rose-700 hover:text-rose-800 dark:text-rose-300"
          title="Remove all demo data"
          onClick={() => {
            void clearDemo()
          }}
        >
          <IconTrash className="size-3" stroke={1.75} />
          Clear
        </Button>
      </div>
    </div>
  )
}
