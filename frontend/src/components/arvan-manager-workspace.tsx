import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  IconDatabaseImport,
  IconDotsVertical,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconServer,
} from '@tabler/icons-react'

import {
  ArvanManagerServerDetail,
  ArvanManagerServerDetailSkeleton,
} from '@/components/arvan-manager-server-detail'
import {
  ArvanManagerServersSkeleton,
  ArvanManagerWorkspaceHeaderSkeleton,
} from '@/components/arvan-manager-servers-skeleton'
import { ArvanServerImportButton } from '@/components/arvan-server-import-button'
import { ManagerSearchFallback } from '@/components/manager-search-fallback'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useArvanManagerAccounts,
  useArvanManagerServers,
} from '@/hooks/use-arvan-manager'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { useArvanAccountSync } from '@/hooks/use-arvan-account-sync'
import { useManagerSearchFallback } from '@/hooks/use-manager-search-fallback'
import type { LiveArvanServer } from '@/lib/arvan-manager-api'
import { arvanServerIdsMatch } from '@/lib/arvan-manager-server-id'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { entityRecordRoute } from '@/lib/entity-record-route'
import {
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { cn } from '@/lib/utils'

type ArvanManagerWorkspaceProps = {
  accountId: string
  selectedServerId?: string
}

function osLabel(server: LiveArvanServer): string | null {
  const parts = [server.os_name, server.os_version].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : null
}

export function ArvanManagerWorkspace({
  accountId,
  selectedServerId,
}: ArvanManagerWorkspaceProps) {
  const { openRecord } = useEntityRecordPopup()
  const { data: accounts = [], isLoading: accountsLoading } =
    useArvanManagerAccounts()
  const account = accounts.find((entry) => entry.id === accountId)
  const {
    data: servers,
    isLoading: serversLoading,
    isFetching,
    refetch,
    error,
  } = useArvanManagerServers(accountId)
  const { sync, isSyncing, syncingAccountId } = useArvanAccountSync()

  const [search, setSearch] = React.useState('')
  const [switchingAccount, setSwitchingAccount] = React.useState(false)

  React.useEffect(() => {
    setSearch('')
    setSwitchingAccount(true)
  }, [accountId])

  React.useEffect(() => {
    if (!isFetching) {
      setSwitchingAccount(false)
    }
  }, [isFetching, accountId])

  const serverList = servers ?? []
  const showServersSkeleton =
    serversLoading ||
    switchingAccount ||
    (isFetching && serverList.length === 0)

  const selectedServer = React.useMemo(() => {
    if (!selectedServerId) {
      return null
    }
    return (
      serverList.find((server) =>
        arvanServerIdsMatch(selectedServerId, server.id),
      ) ?? null
    )
  }, [serverList, selectedServerId])

  const filteredServers = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return serverList
    }

    return serverList.filter((server) => {
      const haystack = [
        server.label,
        server.server_type ?? '',
        server.region,
        server.status,
        server.ipv4 ?? '',
        server.ipv6 ?? '',
        osLabel(server) ?? '',
        server.server_name ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [serverList, search])

  const searchActive = search.trim().length > 0

  const {
    matchingServers,
    matchingDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({
    query: search,
    arvanAccountId: accountId,
  })

  const accountLabel =
    account?.account_name?.trim() ||
    account?.account_email ||
    accountId
  const syncingThisAccount = syncingAccountId === accountId

  if (accountsLoading || (serversLoading && !account)) {
    return (
      <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
        <ArvanManagerWorkspaceHeaderSkeleton />
        <div className="rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <Skeleton className="h-8 w-full max-w-xs" />
            <Skeleton className="h-4 w-16" />
          </div>
          <ArvanManagerServersSkeleton />
        </div>
      </div>
    )
  }

  if (!account) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">Account not found</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          This Arvan account is not linked or no longer exists in SelfOS.
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ArvanBrandIcon size="md" />
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {account.account_email}
            </h2>
            <Badge
              variant={account.is_active ? 'default' : 'secondary'}
              className="text-[10px] uppercase"
              style={
                account.is_active
                  ? { backgroundColor: `${arvanBrandColor}e6` }
                  : undefined
              }
            >
              {account.is_active ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Live Arvan Cloud servers
            {account.account_name ? (
              <>
                {' '}
                · <span>{account.account_name}</span>
              </>
            ) : null}
            {' · '}
            <Link
              {...entityRecordRoute('arvan-accounts', account.id)}
              className="hover:text-[#00a0e9] hover:underline"
            >
              Account details
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <IconRefresh
              className={cn('size-4', isFetching && 'animate-spin')}
            />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSyncing}
            onClick={() => sync(accountId)}
          >
            <IconDatabaseImport className="size-4" />
            {syncingThisAccount ? 'Syncing…' : 'Sync to SelfOS'}
          </Button>
          <ArvanServerImportButton
            accountId={accountId}
            accountLabel={accountLabel}
            onImported={() => void refetch()}
            variant="outline"
          />
        </div>
      </div>

      {selectedServerId ? (
        error ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-4 py-10 text-center">
            <p className="max-w-lg text-sm text-destructive">
              {formatApiErrorMessage(error)}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <IconRefresh
                className={cn('size-4', isFetching && 'animate-spin')}
              />
              Try again
            </Button>
          </div>
        ) : showServersSkeleton ? (
          <ArvanManagerServerDetailSkeleton />
        ) : selectedServer ? (
          <ArvanManagerServerDetail
            accountId={accountId}
            accountLabel={accountLabel}
            server={selectedServer}
            isFetching={isFetching}
            isSyncing={isSyncing}
            syncingThisAccount={syncingThisAccount}
            onRefresh={() => void refetch()}
            onSync={() => sync(accountId)}
            onImported={() => void refetch()}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-4 py-10 text-center">
            <h3 className="text-base font-semibold">Server not found</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              This Arvan server is not in the current account snapshot.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link
                to="/servers/arvan-manager/$accountId"
                params={{ accountId }}
                search={{}}
              >
                Back to all servers
              </Link>
            </Button>
          </div>
        )
      ) : (
        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
              <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search servers, domains, or IPs…"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {showServersSkeleton ? (
                <Skeleton className="inline-block h-3 w-16" />
              ) : (
                <>
                  {filteredServers.length} server
                  {filteredServers.length === 1 ? '' : 's'}
                  {account.linked_server_count > 0 ? (
                    <>
                      {' '}
                      · {account.linked_server_count} in SelfOS
                    </>
                  ) : null}
                </>
              )}
            </p>
          </div>

          {error ? (
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <p className="max-w-lg text-sm text-destructive">
                {formatApiErrorMessage(error)}
              </p>
              <Button asChild variant="outline" size="sm">
                <Link {...entityRecordRoute('arvan-accounts', account.id)}>
                  Open Arvan account
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void refetch()}
                disabled={isFetching}
              >
                <IconRefresh
                  className={cn('size-4', isFetching && 'animate-spin')}
                />
                Try again
              </Button>
            </div>
          ) : showServersSkeleton ? (
            <ArvanManagerServersSkeleton />
          ) : filteredServers.length === 0 ? (
            searchActive && fallbackFetching ? (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                Searching SelfOS servers, domains, and IPs…
              </div>
            ) : hasFallbackResults ? (
              <ManagerSearchFallback
                servers={matchingServers}
                domains={matchingDomains}
                description="No live Arvan servers matched. These SelfOS servers and domains match your search instead."
              />
            ) : (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                {serverList.length === 0
                  ? 'No Arvan servers in this account yet.'
                  : searchActive
                    ? 'No servers, domains, or IPs match your search.'
                    : 'No servers match your search.'}
              </div>
            )
          ) : (
            <div
              className={cn(
                'relative',
                isFetching && !switchingAccount && 'opacity-70',
              )}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[6.5rem]">Plan</TableHead>
                    <TableHead className="min-w-[10rem]">Name</TableHead>
                    <TableHead>IPv4</TableHead>
                    <TableHead className="w-[6.5rem]">Region</TableHead>
                    <TableHead className="w-[6.5rem]">Status</TableHead>
                    <TableHead className="w-[3rem]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredServers.map((server) => {
                    const os = osLabel(server)

                    return (
                      <TableRow key={server.id}>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {server.server_type ?? '—'}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[14rem]">
                          <Link
                            to="/servers/arvan-manager/$accountId"
                            params={{ accountId }}
                            search={{ server: server.id }}
                            className="block min-w-0 hover:underline"
                          >
                            <div className="truncate font-medium">
                              {server.label}
                            </div>
                            {os ? (
                              <div className="truncate text-xs text-muted-foreground">
                                {os}
                              </div>
                            ) : null}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-[12rem]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <div className="truncate font-mono text-xs">
                              {server.ipv4 ?? '—'}
                            </div>
                            {server.server_id ? (
                              <Link
                                {...entityRecordRoute('servers', server.server_id)}
                                title={
                                  server.server_name
                                    ? `Server: ${server.server_name} · Alt+click to preview`
                                    : 'Linked server · Alt+click to preview'
                                }
                                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                                onClick={(event) => {
                                  if (event.altKey) {
                                    event.preventDefault()
                                    event.stopPropagation()
                                    openRecord('servers', server.server_id!)
                                  }
                                }}
                              >
                                <IconServer className="size-3.5" stroke={1.75} />
                                <span className="sr-only">
                                  {server.server_name
                                    ? `Open server ${server.server_name}`
                                    : 'Open linked server'}
                                </span>
                              </Link>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {server.region}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={serverStatusVariant(server.status)}
                            className="text-[10px] capitalize"
                          >
                            {serverStatusLabel(server.status)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8"
                              >
                                <IconDotsVertical className="size-4" />
                                <span className="sr-only">Server actions</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link
                                  to="/servers/arvan-manager/$accountId"
                                  params={{ accountId }}
                                  search={{ server: server.id }}
                                >
                                  <IconServer className="size-4" />
                                  View details
                                </Link>
                              </DropdownMenuItem>
                              {server.server_id ? (
                                <DropdownMenuItem asChild>
                                  <Link
                                    {...entityRecordRoute(
                                      'servers',
                                      server.server_id,
                                    )}
                                  >
                                    <IconServer className="size-4" />
                                    Open server
                                  </Link>
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem disabled>
                                  <IconPlus className="size-4" />
                                  Not in SelfOS — use Sync
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              {isFetching && !switchingAccount ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 animate-pulse bg-background/20"
                />
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  )
}