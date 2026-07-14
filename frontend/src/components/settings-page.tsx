import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  IconCheck,
  IconChevronRight,
  IconDeviceDesktop,
  IconLayoutSidebar,
  IconMoon,
  IconSun,
} from '@tabler/icons-react'
import { Circle } from 'lucide-react'
import { useTheme } from 'next-themes'

import { apiGet } from '@/lib/api'
import {
  formatLastSuccessfulRequest,
  useActiveWebSocketCount,
  useLastSuccessfulRequestAt,
} from '@/lib/backend-status'
import { resolveBackendUrl, resolveConnectionMode } from '@/lib/backend-url'
import { ImportMeSshKeysButton } from '@/components/import-me-ssh-keys-button'
import { SettingsDatabaseSection } from '@/components/settings-database-section'
import { Button } from '@/components/ui/button'
import { useSidebarModules } from '@/hooks/use-sidebar-modules'
import {
  countEnabledModules,
  sidebarModuleGroups,
} from '@/lib/sidebar-modules'
import { cn } from '@/lib/utils'

type ThemeChoice = 'light' | 'dark' | 'system'

const THEME_OPTIONS: {
  value: ThemeChoice
  label: string
  description: string
  icon: typeof IconSun
}[] = [
  {
    value: 'light',
    label: 'Light',
    description: 'Bright surfaces and dark text',
    icon: IconSun,
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Dim surfaces for low-light use',
    icon: IconMoon,
  },
  {
    value: 'system',
    label: 'System',
    description: 'Follow your OS appearance',
    icon: IconDeviceDesktop,
  },
]

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="text-sm font-medium">{title}</h2>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="rounded-xl border border-border/60 bg-card p-4 lg:p-5">
        {children}
      </div>
    </section>
  )
}

function SettingsRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-2 py-3 text-sm first:pt-0 last:pb-0 sm:grid-cols-[180px_1fr] sm:items-start sm:gap-4">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  // Env-only: identical on SSR and first client render (hydration-safe).
  const connectionMode = resolveConnectionMode()
  // window-dependent values: fill after mount so SSR HTML matches hydration.
  const [clientOrigins, setClientOrigins] = React.useState<{
    backendUrl: string
    frontendOrigin: string
  } | null>(null)
  const lastSuccessfulRequestAt = useLastSuccessfulRequestAt()
  const activeWebSocketCount = useActiveWebSocketCount()
  const { state: modulesState, ready: modulesReady } = useSidebarModules()
  const moduleGroups = React.useMemo(() => sidebarModuleGroups(), [])
  const moduleCounts = countEnabledModules(modulesState)
  const totalModuleGroups = moduleGroups.length
  const totalModuleSections = moduleGroups.reduce(
    (sum, group) => sum + group.sections.length,
    0,
  )

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<{ status: string }>('/health'),
    refetchInterval: 15_000,
    retry: false,
  })

  const online = health?.status === 'ok'
  const activeTheme = mounted ? (theme as ThemeChoice | undefined) : undefined

  React.useEffect(() => {
    setMounted(true)
    setClientOrigins({
      backendUrl: resolveBackendUrl(),
      frontendOrigin: window.location.origin,
    })
  }, [])

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 lg:px-6 lg:py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-base text-muted-foreground">
          System-wide preferences for SelfOS — appearance, sidebar modules, SSH
          keys, database backup, backend connection, and environment details.
        </p>
      </header>

      <SettingsSection
        title="Appearance"
        description="Choose how SelfOS looks across the admin UI."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon
            const selected = activeTheme === option.value
            return (
              <button
                key={option.value}
                type="button"
                className={cn(
                  'rounded-xl border px-4 py-3 text-left transition-colors',
                  selected
                    ? 'border-primary/40 bg-primary/5'
                    : 'border-border/60 bg-background hover:border-primary/25 hover:bg-muted/30',
                )}
                onClick={() => setTheme(option.value)}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className={cn(
                      'size-4',
                      option.value === 'light'
                        ? 'text-amber-500'
                        : option.value === 'dark'
                          ? 'text-indigo-400'
                          : 'text-muted-foreground',
                    )}
                  />
                  {selected ? (
                    <IconCheck className="size-4 text-primary" />
                  ) : null}
                </div>
                <p className="mt-2 text-sm font-medium">{option.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {option.description}
                </p>
              </button>
            )
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Sidebar modules"
        description="Simplify the left panel by hiding groups and sections you do not use."
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40">
              <IconLayoutSidebar className="size-5 text-muted-foreground" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium">Navigation modules</p>
              <p className="text-sm text-muted-foreground">
                {modulesReady
                  ? `${moduleCounts.groups}/${totalModuleGroups} groups · ${moduleCounts.sections}/${totalModuleSections} sections visible in the left panel`
                  : 'Loading module preferences…'}
              </p>
            </div>
          </div>
          <Button asChild className="shrink-0 gap-1.5 sm:self-center">
            <Link to="/settings/modules">
              Manage modules
              <IconChevronRight className="size-4" />
            </Link>
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection
        title="SSH keys"
        description="Import your machine's default OpenSSH private keys into the Me person so deployments and server access can use them."
      >
        <div className="divide-y divide-border/60">
          <SettingsRow label="Local keys">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Reads{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  ~/.ssh/id_ed25519
                </code>
                ,{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  id_rsa
                </code>
                , and{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  id_ecdsa
                </code>{' '}
                from the host running the backend, then stores them on{' '}
                <span className="font-medium text-foreground">Me</span>. Existing
                keys with the same name or value are updated, not duplicated.
              </p>
              <ImportMeSshKeysButton label="Import default keys" />
            </div>
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Database"
        description="Export, import, or wipe the local SelfOS SQLite database (does not affect cloud resources)."
      >
        <SettingsDatabaseSection />
      </SettingsSection>

      <SettingsSection
        title="Backend"
        description="Connection details for the Rust API that powers SelfOS."
      >
        <div className="divide-y divide-border/60">
          <SettingsRow label="Status">
            <span className="inline-flex items-center gap-2 font-medium">
              <Circle
                className={cn(
                  'size-3',
                  online
                    ? 'fill-emerald-500 text-emerald-500'
                    : 'fill-destructive text-destructive',
                )}
                strokeWidth={0}
              />
              {online ? 'Connected' : 'Offline'}
            </span>
          </SettingsRow>
          <SettingsRow label="API URL">
            <p className="font-mono text-xs break-all">
              {clientOrigins?.backendUrl ?? '—'}
            </p>
          </SettingsRow>
          <SettingsRow label="Connection mode">
            <p className="text-sm text-muted-foreground">{connectionMode}</p>
          </SettingsRow>
          <SettingsRow label="Last successful request">
            <p>{formatLastSuccessfulRequest(lastSuccessfulRequestAt)}</p>
          </SettingsRow>
          <SettingsRow label="Active WebSockets">
            <p>
              {online
                ? String(activeWebSocketCount)
                : 'Unavailable while offline'}
            </p>
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Environment"
        description="Build and runtime information for this SelfOS instance."
      >
        <div className="divide-y divide-border/60">
          <SettingsRow label="Frontend origin">
            <p className="font-mono text-xs break-all">
              {clientOrigins?.frontendOrigin ?? '—'}
            </p>
          </SettingsRow>
          <SettingsRow label="Configured backend">
            <p className="font-mono text-xs break-all">
              {import.meta.env.VITE_BACKEND_URL?.trim() || 'Not set (auto-detect)'}
            </p>
          </SettingsRow>
          <SettingsRow label="Build mode">
            <p>{import.meta.env.DEV ? 'Development' : 'Production'}</p>
          </SettingsRow>
          <SettingsRow label="API docs">
            <a
              href="/swagger-ui/"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              Open Swagger UI
            </a>
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  )
}