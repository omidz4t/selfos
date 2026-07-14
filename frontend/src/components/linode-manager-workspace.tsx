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
  LinodeManagerInstanceDetail,
  LinodeManagerInstanceDetailSkeleton,
} from '@/components/linode-manager-instance-detail'
import {
  LinodeManagerInstancesSkeleton,
  LinodeManagerWorkspaceHeaderSkeleton,
} from '@/components/linode-manager-instances-skeleton'
import { LinodeCreateServerButton } from '@/components/linode-create-server-button'
import { LinodeServerImportButton } from '@/components/linode-server-import-button'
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
  useLinodeManagerAccounts,
  useLinodeManagerInstances,
} from '@/hooks/use-linode-manager'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { useLinodeAccountSync } from '@/hooks/use-linode-account-sync'
import type { LiveLinodeInstance } from '@/lib/linode-manager-api'
import { useManagerSearchFallback } from '@/hooks/use-manager-search-fallback'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { linodeBrandColor } from '@/lib/linode-brand'
import {
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { linodeInstanceIdsMatch } from '@/lib/linode-manager-instance-id'
import { cn } from '@/lib/utils'

type LinodeManagerWorkspaceProps = {
  accountId: string
  selectedInstanceId?: string
}

function osLabel(instance: LiveLinodeInstance): string | null {
  const parts = [instance.os_name, instance.os_version].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : null
}

export function LinodeManagerWorkspace({
  accountId,
  selectedInstanceId,
}: LinodeManagerWorkspaceProps) {
  const { openRecord } = useEntityRecordPopup()
  const { data: accounts = [], isLoading: accountsLoading } =
    useLinodeManagerAccounts()
  const account = accounts.find((entry) => entry.id === accountId)
  const {
    data: instances,
    isLoading: instancesLoading,
    isFetching,
    refetch,
    error,
  } = useLinodeManagerInstances(accountId)
  const { sync, isSyncing, syncingAccountId } = useLinodeAccountSync()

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

  const instanceList = instances ?? []

  const showInstancesSkeleton =
    instancesLoading ||
    switchingAccount ||
    (isFetching && instanceList.length === 0)

  const selectedInstance = React.useMemo(() => {
    if (!selectedInstanceId) {
      return null
    }
    return (
      instanceList.find((instance) =>
        linodeInstanceIdsMatch(selectedInstanceId, instance.id),
      ) ?? null
    )
  }, [instanceList, selectedInstanceId])

  const filteredInstances = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return instanceList
    }

    return instanceList.filter((instance) => {
      const haystack = [
        instance.label,
        instance.instance_type,
        instance.region,
        instance.status,
        instance.ipv4 ?? '',
        instance.ipv6 ?? '',
        osLabel(instance) ?? '',
        instance.server_name ?? '',
        ...instance.tags,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [instanceList, search])

  const searchActive = search.trim().length > 0

  const {
    matchingServers,
    matchingDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({
    query: search,
    linodeAccountId: accountId,
  })

  const accountLabel = account?.account_email ?? accountId
  const syncingThisAccount = syncingAccountId === accountId

  if (accountsLoading || (instancesLoading && !account)) {
    return (
      <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
        <LinodeManagerWorkspaceHeaderSkeleton />
        <div className="rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <Skeleton className="h-8 w-full max-w-xs" />
            <Skeleton className="h-4 w-16" />
          </div>
          <LinodeManagerInstancesSkeleton />
        </div>
      </div>
    )
  }

  if (!account) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">Account not found</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          This Linode account is not linked or no longer exists in SelfOS.
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {account.account_email}
            </h2>
            <Badge
              variant={account.is_active ? 'default' : 'secondary'}
              className="text-[10px] uppercase"
              style={
                account.is_active
                  ? { backgroundColor: `${linodeBrandColor}e6` }
                  : undefined
              }
            >
              {account.is_active ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Live Linode instances
            {account.account_username ? (
              <>
                {' '}
                · <span>{account.account_username}</span>
              </>
            ) : null}
            {' · '}
            <Link
              {...entityRecordRoute('linode-accounts', account.id)}
              className="hover:text-[#00b050] hover:underline"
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
          <LinodeServerImportButton
            accountId={accountId}
            accountLabel={accountLabel}
            onImported={() => void refetch()}
            variant="outline"
          />
          <LinodeCreateServerButton
            accountId={accountId}
            initialAccountLabel={accountLabel}
            onCreated={() => void refetch()}
            variant="outline"
          />
        </div>
      </div>

      {selectedInstanceId ? (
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
        ) : showInstancesSkeleton ? (
          <LinodeManagerInstanceDetailSkeleton />
        ) : selectedInstance ? (
          <LinodeManagerInstanceDetail
            accountId={accountId}
            accountLabel={accountLabel}
            instance={selectedInstance}
            isFetching={isFetching}
            isSyncing={isSyncing}
            syncingThisAccount={syncingThisAccount}
            onRefresh={() => void refetch()}
            onSync={() => sync(accountId)}
            onImported={() => void refetch()}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-4 py-10 text-center">
            <h3 className="text-base font-semibold">Instance not found</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              This Linode instance is not in the current account snapshot.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link
                to="/servers/linode-manager/$accountId"
                params={{ accountId }}
                search={{}}
              >
                Back to all instances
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
                placeholder="Search instances, servers, domains, or IPs…"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {showInstancesSkeleton ? (
                <Skeleton className="inline-block h-3 w-16" />
              ) : (
                <>
                  {filteredInstances.length} instance
                  {filteredInstances.length === 1 ? '' : 's'}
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
                <Link {...entityRecordRoute('linode-accounts', account.id)}>
                  Open Linode account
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
          ) : showInstancesSkeleton ? (
            <LinodeManagerInstancesSkeleton />
          ) : filteredInstances.length === 0 ? (
            searchActive && fallbackFetching ? (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                Searching SelfOS servers, domains, and IPs…
              </div>
            ) : hasFallbackResults ? (
              <ManagerSearchFallback
                servers={matchingServers}
                domains={matchingDomains}
                description="No live Linode instances matched. These SelfOS servers and domains match your search instead."
              />
            ) : (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                {instanceList.length === 0
                  ? 'No Linode instances in this account yet.'
                  : searchActive
                    ? 'No instances, servers, domains, or IPs match your search.'
                    : 'No instances match your search.'}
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
                  {filteredInstances.map((instance) => {
                    const os = osLabel(instance)

                    return (
                      <TableRow key={instance.id}>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {instance.instance_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[14rem]">
                          <Link
                            to="/servers/linode-manager/$accountId"
                            params={{ accountId }}
                            search={{ instance: instance.id }}
                            className="block min-w-0 hover:underline"
                          >
                            <div className="truncate font-medium">
                              {instance.label}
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
                              {instance.ipv4 ?? '—'}
                            </div>
                            {instance.server_id ? (
                              <Link
                                {...entityRecordRoute('servers', instance.server_id)}
                                title={
                                  instance.server_name
                                    ? `Server: ${instance.server_name} · Alt+click to preview`
                                    : 'Linked server · Alt+click to preview'
                                }
                                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                                onClick={(event) => {
                                  if (event.altKey) {
                                    event.preventDefault()
                                    event.stopPropagation()
                                    openRecord('servers', instance.server_id!)
                                  }
                                }}
                                onKeyDown={(event) => {
                                  if (
                                    event.altKey &&
                                    event.key === 'Enter' &&
                                    instance.server_id
                                  ) {
                                    event.preventDefault()
                                    event.stopPropagation()
                                    openRecord('servers', instance.server_id)
                                  }
                                }}
                              >
                                <IconServer className="size-3.5" stroke={1.75} />
                                <span className="sr-only">
                                  {instance.server_name
                                    ? `Open server ${instance.server_name}`
                                    : 'Open linked server'}
                                </span>
                              </Link>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {instance.region}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={serverStatusVariant(instance.status)}
                            className="text-[10px] capitalize"
                          >
                            {serverStatusLabel(instance.status)}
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
                                <span className="sr-only">Instance actions</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link
                                  to="/servers/linode-manager/$accountId"
                                  params={{ accountId }}
                                  search={{ instance: instance.id }}
                                >
                                  <IconServer className="size-4" />
                                  View details
                                </Link>
                              </DropdownMenuItem>
                              {instance.server_id ? (
                                <DropdownMenuItem asChild>
                                  <Link
                                    {...entityRecordRoute(
                                      'servers',
                                      instance.server_id,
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