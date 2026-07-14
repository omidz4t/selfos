import * as React from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  IconArrowLeft,
  IconArrowsExchange,
  IconSearch,
  IconServer,
} from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { ManagerSearchFallback } from '@/components/manager-search-fallback'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useManagerSearchFallback } from '@/hooks/use-manager-search-fallback'
import {
  useLinodeManagerAccounts,
  useLinodeManagerInstances,
} from '@/hooks/use-linode-manager'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import {
  linodeInstanceIdsMatch,
  normalizeLinodeInstanceId,
} from '@/lib/linode-manager-instance-id'
import type { LiveLinodeInstance } from '@/lib/linode-manager-api'
import {
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { cn } from '@/lib/utils'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from '@/components/ui/sidebar'

function instanceSearchHaystack(instance: LiveLinodeInstance): string {
  return [
    instance.label,
    instance.instance_type,
    instance.region,
    instance.status,
    instance.ipv4 ?? '',
    instance.ipv6 ?? '',
    instance.server_name ?? '',
    ...instance.tags,
  ]
    .join(' ')
    .toLowerCase()
}

export function LinodeManagerSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const searchParams = useRouterState({
    select: (state) => state.location.search,
  })
  const reduceMotion = useReducedMotion()
  const { data: accounts = [], isLoading: accountsLoading } =
    useLinodeManagerAccounts()

  const activeAccountId = React.useMemo(() => {
    const match = pathname.match(/^\/servers\/linode-manager\/([^/]+)$/)
    return match?.[1] ?? null
  }, [pathname])

  const activeInstanceId = React.useMemo(() => {
    if (!searchParams || typeof searchParams !== 'object') {
      return null
    }
    const value = (searchParams as { instance?: string | number }).instance
    return normalizeLinodeInstanceId(value) ?? null
  }, [searchParams])

  const activeAccount = accounts.find((entry) => entry.id === activeAccountId)

  const {
    data: instances,
    isLoading: instancesLoading,
    isFetching: instancesFetching,
  } = useLinodeManagerInstances(activeAccountId ?? undefined)

  const [search, setSearch] = React.useState('')
  const [accountPickerOpen, setAccountPickerOpen] = React.useState(false)

  const instanceList = instances ?? []

  const searchActive = search.trim().length > 0

  const filteredInstances = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return instanceList
    }
    return instanceList.filter((instance) =>
      instanceSearchHaystack(instance).includes(query),
    )
  }, [instanceList, search])

  const {
    matchingServers,
    matchingDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({
    query: search,
    linodeAccountId: activeAccountId ?? undefined,
  })

  const listKey = `${search.trim().toLowerCase()}:${filteredInstances.map((entry) => entry.id).join(',')}`

  const showInstanceSkeleton =
    Boolean(activeAccountId) &&
    (instancesLoading || (instancesFetching && instanceList.length === 0))

  const accountLabel =
    activeAccount?.account_username?.trim() ||
    activeAccount?.account_email ||
    'Linode account'

  return (
    <SidebarGroup className="py-2">
      <SidebarMenu className="px-2 pb-2">
        <SidebarMenuItem>
          <SidebarMenuButton asChild className="font-medium">
            <Link to="/groups/$groupId" params={{ groupId: 'servers' }}>
              <IconArrowLeft className="size-4" />
              <span>Back to Servers</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>

      <SidebarMenu className="px-2 pb-2">
        <SidebarMenuItem>
          <Popover open={accountPickerOpen} onOpenChange={setAccountPickerOpen}>
            <PopoverTrigger asChild>
              <SidebarMenuButton
                type="button"
                size="lg"
                className="h-auto min-h-11 gap-2.5 py-2.5 data-[state=open]:bg-sidebar-accent"
                disabled={accountsLoading || accounts.length === 0}
                title={
                  activeAccount
                    ? `Switch Linode account (${activeAccount.account_email})`
                    : 'Switch Linode account'
                }
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background/80"
                  style={{ borderColor: `${linodeBrandColor}35` }}
                >
                  <LinodeBrandIcon size="md" />
                </span>
                <span className="min-w-0 flex-1 text-left leading-tight">
                  <span className="block text-sm font-medium">Servers</span>
                  <span
                    className="block truncate text-[11px] text-muted-foreground"
                    title={activeAccount?.account_email}
                  >
                    {accountsLoading
                      ? 'Loading accounts…'
                      : accounts.length === 0
                        ? 'No Linode accounts'
                        : accountLabel}
                  </span>
                </span>
                <IconArrowsExchange className="size-4 shrink-0 text-muted-foreground" />
              </SidebarMenuButton>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1">
              <p className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground">
                Linode accounts
              </p>
              {accountsLoading ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  Loading accounts…
                </p>
              ) : accounts.length === 0 ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  No Linode accounts with API tokens yet.
                </p>
              ) : (
                <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                  {accounts.map((account) => {
                    const isActive = activeAccountId === account.id
                    const label =
                      account.account_username?.trim() || account.account_email

                    return (
                      <Button
                        key={account.id}
                        type="button"
                        variant={isActive ? 'secondary' : 'ghost'}
                        className="h-auto min-h-8 justify-start gap-2 px-2 py-1.5 text-left font-normal"
                        asChild
                      >
                        <Link
                          to="/servers/linode-manager/$accountId"
                          params={{ accountId: account.id }}
                          search={{}}
                          onClick={() => setAccountPickerOpen(false)}
                        >
                          <LinodeBrandIcon size="sm" />
                          <span className="min-w-0 flex-1 truncate text-xs">
                            {label}
                          </span>
                          {isActive ? (
                            <Badge
                              variant="outline"
                              className="h-4 shrink-0 px-1 text-[9px] uppercase"
                            >
                              Current
                            </Badge>
                          ) : null}
                        </Link>
                      </Button>
                    )
                  })}
                </div>
              )}
            </PopoverContent>
          </Popover>
        </SidebarMenuItem>
      </SidebarMenu>

      <SidebarGroupContent className="px-2">
        <div className="relative mb-2">
          <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search servers, IPs…"
            className="h-8 pl-8 text-xs"
            disabled={!activeAccountId}
          />
        </div>
        <SidebarMenu className="relative">
          {!activeAccountId ? (
            <SidebarMenuItem>
              <p className="px-2 py-3 text-xs text-muted-foreground">
                {accountsLoading
                  ? 'Loading Linode accounts…'
                  : accounts.length === 0
                    ? 'No Linode accounts with API tokens yet.'
                    : 'Pick a Linode account to browse live servers.'}
              </p>
            </SidebarMenuItem>
          ) : showInstanceSkeleton ? (
            <div className="flex flex-col gap-1 px-0.5">
              {Array.from({ length: 6 }, (_, index) => (
                <SidebarMenuSkeleton key={index} showIcon />
              ))}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {filteredInstances.length === 0 ? (
                searchActive && fallbackFetching ? (
                  <SidebarMenuItem key="fallback-loading">
                    <p className="px-2 py-3 text-xs text-muted-foreground">
                      Searching servers and domains…
                    </p>
                  </SidebarMenuItem>
                ) : hasFallbackResults ? (
                  <SidebarMenuItem key="fallback">
                    <ManagerSearchFallback
                      compact
                      servers={matchingServers}
                      domains={matchingDomains}
                      title="Matching in SelfOS"
                      description="No live instances matched. These servers and domains match your search."
                    />
                  </SidebarMenuItem>
                ) : (
                  <SidebarMenuItem key="empty">
                    <motion.p
                      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="px-2 py-3 text-xs text-muted-foreground"
                    >
                      {instanceList.length === 0
                        ? 'No Linode instances in this account yet.'
                        : 'No servers or domains match your search.'}
                    </motion.p>
                  </SidebarMenuItem>
                )
              ) : (
                filteredInstances.map((instance, index) => {
                  const isActive = linodeInstanceIdsMatch(
                    activeInstanceId,
                    instance.id,
                  )
                  const tooltip = [
                    instance.label,
                    instance.ipv4,
                    serverStatusLabel(instance.status),
                  ]
                    .filter(Boolean)
                    .join(' · ')

                  return (
                    <SidebarMenuItem
                      key={`${listKey}:${instance.id}`}
                      className="relative"
                    >
                      {isActive && !reduceMotion ? (
                        <motion.span
                          layoutId="linode-manager-active-instance"
                          className="absolute inset-0 rounded-md bg-sidebar-accent"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                          }}
                        />
                      ) : null}
                      <motion.div
                        className="relative z-10"
                        initial={
                          reduceMotion ? false : { opacity: 0, x: 10 }
                        }
                        animate={{ opacity: 1, x: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, x: -6 }}
                        transition={{
                          duration: 0.2,
                          delay: reduceMotion ? 0 : index * 0.03,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          tooltip={tooltip}
                          className={cn(
                            isActive &&
                              !reduceMotion &&
                              'bg-transparent hover:bg-sidebar-accent/80 data-[active=true]:bg-transparent',
                          )}
                        >
                          <Link
                            to="/servers/linode-manager/$accountId"
                            params={{ accountId: activeAccountId }}
                            search={{ instance: instance.id }}
                            activeOptions={{
                              exact: true,
                              includeSearch: true,
                            }}
                            aria-current={isActive ? 'page' : undefined}
                          >
                            <IconServer className="size-4 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">
                              {instance.label}
                            </span>
                            <Badge
                              variant={serverStatusVariant(instance.status)}
                              className="h-4 shrink-0 px-1 text-[9px] capitalize"
                            >
                              {serverStatusLabel(instance.status)}
                            </Badge>
                          </Link>
                        </SidebarMenuButton>
                      </motion.div>
                    </SidebarMenuItem>
                  )
                })
              )}
            </AnimatePresence>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}