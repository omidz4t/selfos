import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  IconDotsVertical,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconServer,
  IconTrash,
} from '@tabler/icons-react'

import { DnsManagerRecordDialog } from '@/components/dns-manager-record-dialog'
import { ManagerSearchFallback } from '@/components/manager-search-fallback'
import {
  DnsManagerRecordsSkeleton,
  DnsManagerWorkspaceHeaderSkeleton,
} from '@/components/dns-manager-records-skeleton'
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
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  useArvanDnsDomains,
  useArvanDnsRecordMutations,
  useArvanDnsRecords,
} from '@/hooks/use-arvan-dns'
import {
  useCloudflareDnsDomains,
  useCloudflareDnsRecordMutations,
  useCloudflareDnsRecords,
} from '@/hooks/use-cloudflare-dns'
import {
  usePorkbunDnsDomains,
  usePorkbunDnsRecordMutations,
  usePorkbunDnsRecords,
} from '@/hooks/use-porkbun-dns'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import type { LiveDnsRecord as ArvanLiveDnsRecord } from '@/lib/arvan-dns-api'
import type { LiveDnsRecord as CloudflareLiveDnsRecord } from '@/lib/cloudflare-dns-api'
import {
  mergeDnsManagerDomains,
  type UnifiedDnsManagerDomain,
} from '@/lib/dns-manager-domain'
import type { LiveDnsRecord as PorkbunLiveDnsRecord } from '@/lib/porkbun-dns-api'
import {
  displayRecordName,
  formatDnsHost,
  formatDnsTtl,
  supportsProxied,
} from '@/lib/dns-record-form'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { useManagerSearchFallback } from '@/hooks/use-manager-search-fallback'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { cn } from '@/lib/utils'

type DnsManagerWorkspaceProps = {
  domainId: string
}

function ProxyStatus({ record }: { record: CloudflareLiveDnsRecord }) {
  if (!supportsProxied(record.record_type)) {
    return <span className="text-xs text-muted-foreground">DNS only</span>
  }

  if (record.proxied) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#f38020]">
        <CloudflareBrandIcon size="md" />
        Proxied
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CloudflareBrandIcon size="md" className="opacity-35" />
      DNS only
    </span>
  )
}

function CloudflareDnsManagerWorkspace({
  domainId,
  domain,
}: {
  domainId: string
  domain: UnifiedDnsManagerDomain
}) {
  const { openRecord } = useEntityRecordPopup()
  const {
    data: records,
    isLoading: recordsLoading,
    isFetching,
    refetch,
    error,
  } = useCloudflareDnsRecords(domainId)
  const { createMutation, updateMutation, deleteMutation } =
    useCloudflareDnsRecordMutations(domainId)

  const [search, setSearch] = React.useState('')
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [dialogMode, setDialogMode] = React.useState<'create' | 'edit'>(
    'create',
  )
  const [editingRecord, setEditingRecord] = React.useState<
    CloudflareLiveDnsRecord | undefined
  >(undefined)
  const [deleteTarget, setDeleteTarget] =
    React.useState<CloudflareLiveDnsRecord | null>(null)
  const [switchingDomain, setSwitchingDomain] = React.useState(false)

  React.useEffect(() => {
    setSearch('')
    setSwitchingDomain(true)
  }, [domainId])

  React.useEffect(() => {
    if (!isFetching) {
      setSwitchingDomain(false)
    }
  }, [isFetching, domainId])

  const recordList = records ?? []

  const showRecordsSkeleton =
    recordsLoading || switchingDomain || (isFetching && recordList.length === 0)

  const filteredRecords = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return recordList
    }
    return recordList.filter((record) => {
      const haystack = [
        record.record_type,
        record.host,
        record.name,
        record.content,
        record.proxied ? 'proxied' : 'dns only',
        formatDnsTtl(record.ttl),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [recordList, search])

  const searchActive = search.trim().length > 0

  const {
    matchingServers,
    matchingDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({ query: search })

  const openCreate = () => {
    setDialogMode('create')
    setEditingRecord(undefined)
    setDialogOpen(true)
  }

  const openEdit = (record: CloudflareLiveDnsRecord) => {
    setDialogMode('edit')
    setEditingRecord(record)
    setDialogOpen(true)
  }

  const saving =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {domain.name}
            </h2>
            <Badge variant="secondary" className="text-[10px] uppercase">
              {domain.status || 'unknown'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Live DNS records from Cloudflare
            {domain.account_email ? (
              <>
                {' '}
                ·{' '}
                <Link
                  {...entityRecordRoute(
                    domain.accountSectionId,
                    domain.accountId,
                  )}
                  className="hover:text-[#f38020] hover:underline"
                >
                  {domain.account_email}
                </Link>
              </>
            ) : null}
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
          <Button type="button" size="sm" onClick={openCreate}>
            <IconPlus className="size-4" />
            Add record
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search records, servers, domains, or IPs…"
              className="h-8 pl-8 text-xs"
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {showRecordsSkeleton ? (
              <Skeleton className="inline-block h-3 w-16" />
            ) : (
              <>
                {filteredRecords.length} record
                {filteredRecords.length === 1 ? '' : 's'}
              </>
            )}
          </p>
        </div>

        {error ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <p className="max-w-lg text-sm text-destructive">
              {formatApiErrorMessage(error)}
            </p>
            {domain.accountId ? (
              <Button asChild variant="outline" size="sm">
                <Link
                  {...entityRecordRoute(
                    domain.accountSectionId,
                    domain.accountId,
                  )}
                >
                  Open Cloudflare account
                </Link>
              </Button>
            ) : null}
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
        ) : showRecordsSkeleton ? (
          <DnsManagerRecordsSkeleton />
        ) : filteredRecords.length === 0 ? (
          searchActive && fallbackFetching ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Searching SelfOS servers, domains, and IPs…
            </div>
          ) : hasFallbackResults ? (
            <ManagerSearchFallback
              servers={matchingServers}
              domains={matchingDomains}
              description="No DNS records matched. These SelfOS servers and domains match your search instead."
            />
          ) : (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              {recordList.length === 0
                ? 'No DNS records in this zone yet.'
                : searchActive
                  ? 'No records, servers, domains, or IPs match your search.'
                  : 'No records match your search.'}
            </div>
          )
        ) : (
          <div
            className={cn(
              'relative',
              isFetching && !switchingDomain && 'opacity-70',
            )}
          >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[5.5rem]">Type</TableHead>
                <TableHead className="min-w-[10rem]">Name</TableHead>
                <TableHead>Content</TableHead>
                <TableHead className="w-[7rem]">Proxy</TableHead>
                <TableHead className="w-[5.5rem]">TTL</TableHead>
                <TableHead className="w-[3rem]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRecords.map((record) => (
                <TableRow key={record.id}>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {record.record_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[14rem]">
                    <div className="truncate font-medium">
                      {formatDnsHost(record.host)}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {displayRecordName(record.host, domain.name)}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[18rem]">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <div className="truncate font-mono text-xs">
                        {record.content}
                      </div>
                      {record.server_id ? (
                        <Link
                          {...entityRecordRoute('servers', record.server_id)}
                          title={
                            record.server_name
                              ? `Server: ${record.server_name} · Alt+click to preview`
                              : 'Linked server · Alt+click to preview'
                          }
                          className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                          onClick={(event) => {
                            if (event.altKey) {
                              event.preventDefault()
                              event.stopPropagation()
                              openRecord('servers', record.server_id!)
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.altKey && event.key === 'Enter') {
                              event.preventDefault()
                              event.stopPropagation()
                              openRecord('servers', record.server_id!)
                            }
                          }}
                        >
                          <IconServer className="size-3.5" stroke={1.75} />
                          <span className="sr-only">
                            {record.server_name
                              ? `Open server ${record.server_name}`
                              : 'Open linked server'}
                          </span>
                        </Link>
                      ) : null}
                    </div>
                    {record.priority != null ? (
                      <div className="text-xs text-muted-foreground">
                        Priority {record.priority}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <ProxyStatus record={record} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDnsTtl(record.ttl)}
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
                          <span className="sr-only">Record actions</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => openEdit(record)}>
                          <IconPencil className="size-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setDeleteTarget(record)}
                        >
                          <IconTrash className="size-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {isFetching && !switchingDomain ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 animate-pulse bg-background/20"
            />
          ) : null}
          </div>
        )}
      </div>

      <DnsManagerRecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        zoneName={domain.name}
        mode={dialogMode}
        record={editingRecord}
        saving={saving}
        onSubmit={(input) => {
          if (dialogMode === 'create') {
            createMutation.mutate(input, {
              onSuccess: () => setDialogOpen(false),
            })
            return
          }
          if (!editingRecord) {
            return
          }
          updateMutation.mutate(
            { recordId: editingRecord.id, input },
            { onSuccess: () => setDialogOpen(false) },
          )
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
      >
        <DialogContent className="max-w-md gap-0 p-0">
          <div className="space-y-2 px-5 pt-5 pb-4">
            <DialogTitle className="text-[15px] font-semibold tracking-tight">
              Delete DNS record?
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              {deleteTarget ? (
                <>
                  Remove{' '}
                  <span className="font-medium text-foreground">
                    {deleteTarget.record_type}{' '}
                    {displayRecordName(deleteTarget.host, domain.name)}
                  </span>{' '}
                  from Cloudflare. This cannot be undone.
                </>
              ) : null}
            </p>
          </div>
          <DialogFooter className="border-t px-5 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!deleteTarget || deleteMutation.isPending}
              onClick={() => {
                if (!deleteTarget) {
                  return
                }
                deleteMutation.mutate(deleteTarget.id, {
                  onSuccess: () => setDeleteTarget(null),
                })
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PorkbunDnsManagerWorkspace({
  domainId,
  domain,
}: {
  domainId: string
  domain: UnifiedDnsManagerDomain
}) {
  const { openRecord } = useEntityRecordPopup()
  const {
    data: records,
    isLoading: recordsLoading,
    isFetching,
    refetch,
    error,
  } = usePorkbunDnsRecords(domainId)
  const { createMutation, updateMutation, deleteMutation } =
    usePorkbunDnsRecordMutations(domainId)

  const [search, setSearch] = React.useState('')
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [dialogMode, setDialogMode] = React.useState<'create' | 'edit'>(
    'create',
  )
  const [editingRecord, setEditingRecord] = React.useState<
    PorkbunLiveDnsRecord | undefined
  >(undefined)
  const [deleteTarget, setDeleteTarget] =
    React.useState<PorkbunLiveDnsRecord | null>(null)
  const [switchingDomain, setSwitchingDomain] = React.useState(false)

  React.useEffect(() => {
    setSearch('')
    setSwitchingDomain(true)
  }, [domainId])

  React.useEffect(() => {
    if (!isFetching) {
      setSwitchingDomain(false)
    }
  }, [isFetching, domainId])

  const recordList = records ?? []

  const showRecordsSkeleton =
    recordsLoading || switchingDomain || (isFetching && recordList.length === 0)

  const filteredRecords = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return recordList
    }
    return recordList.filter((record) => {
      const haystack = [
        record.record_type,
        record.host,
        record.name,
        record.content,
        formatDnsTtl(record.ttl),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [recordList, search])

  const searchActive = search.trim().length > 0

  const {
    matchingServers,
    matchingDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({ query: search })

  const openCreate = () => {
    setDialogMode('create')
    setEditingRecord(undefined)
    setDialogOpen(true)
  }

  const openEdit = (record: PorkbunLiveDnsRecord) => {
    setDialogMode('edit')
    setEditingRecord(record)
    setDialogOpen(true)
  }

  const saving =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {domain.name}
            </h2>
            <Badge variant="secondary" className="text-[10px] uppercase">
              {domain.status || 'unknown'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Live DNS records from Porkbun
            {domain.account_email ? (
              <>
                {' '}
                ·{' '}
                <Link
                  {...entityRecordRoute(
                    domain.accountSectionId,
                    domain.accountId,
                  )}
                  className="hover:text-[#E91E8C] hover:underline"
                >
                  {domain.account_email}
                </Link>
              </>
            ) : null}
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
          <Button type="button" size="sm" onClick={openCreate}>
            <IconPlus className="size-4" />
            Add record
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search records, servers, domains, or IPs…"
              className="h-8 pl-8 text-xs"
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {showRecordsSkeleton ? (
              <Skeleton className="inline-block h-3 w-16" />
            ) : (
              <>
                {filteredRecords.length} record
                {filteredRecords.length === 1 ? '' : 's'}
              </>
            )}
          </p>
        </div>

        {error ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <p className="max-w-lg text-sm text-destructive">
              {formatApiErrorMessage(error)}
            </p>
            {domain.accountId ? (
              <Button asChild variant="outline" size="sm">
                <Link
                  {...entityRecordRoute(
                    domain.accountSectionId,
                    domain.accountId,
                  )}
                >
                  Open Porkbun account
                </Link>
              </Button>
            ) : null}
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
        ) : showRecordsSkeleton ? (
          <DnsManagerRecordsSkeleton />
        ) : filteredRecords.length === 0 ? (
          searchActive && fallbackFetching ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Searching SelfOS servers, domains, and IPs…
            </div>
          ) : hasFallbackResults ? (
            <ManagerSearchFallback
              servers={matchingServers}
              domains={matchingDomains}
              description="No DNS records matched. These SelfOS servers and domains match your search instead."
            />
          ) : (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              {recordList.length === 0
                ? 'No DNS records for this domain yet.'
                : searchActive
                  ? 'No records, servers, domains, or IPs match your search.'
                  : 'No records match your search.'}
            </div>
          )
        ) : (
          <div
            className={cn(
              'relative',
              isFetching && !switchingDomain && 'opacity-70',
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[5.5rem]">Type</TableHead>
                  <TableHead className="min-w-[10rem]">Name</TableHead>
                  <TableHead>Content</TableHead>
                  <TableHead className="w-[5.5rem]">TTL</TableHead>
                  <TableHead className="w-[3rem]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {record.record_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[14rem]">
                      <div className="truncate font-medium">
                        {formatDnsHost(record.host)}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {displayRecordName(record.host, domain.name)}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[18rem]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div className="truncate font-mono text-xs">
                          {record.content}
                        </div>
                        {record.server_id ? (
                          <Link
                            {...entityRecordRoute('servers', record.server_id)}
                            title={
                              record.server_name
                                ? `Server: ${record.server_name} · Alt+click to preview`
                                : 'Linked server · Alt+click to preview'
                            }
                            className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                            onClick={(event) => {
                              if (event.altKey) {
                                event.preventDefault()
                                event.stopPropagation()
                                openRecord('servers', record.server_id!)
                              }
                            }}
                            onKeyDown={(event) => {
                              if (event.altKey && event.key === 'Enter') {
                                event.preventDefault()
                                event.stopPropagation()
                                openRecord('servers', record.server_id!)
                              }
                            }}
                          >
                            <IconServer className="size-3.5" stroke={1.75} />
                            <span className="sr-only">
                              {record.server_name
                                ? `Open server ${record.server_name}`
                                : 'Open linked server'}
                            </span>
                          </Link>
                        ) : null}
                      </div>
                      {record.priority != null ? (
                        <div className="text-xs text-muted-foreground">
                          Priority {record.priority}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDnsTtl(record.ttl)}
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
                            <span className="sr-only">Record actions</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => openEdit(record)}>
                            <IconPencil className="size-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setDeleteTarget(record)}
                          >
                            <IconTrash className="size-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {isFetching && !switchingDomain ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 animate-pulse bg-background/20"
              />
            ) : null}
          </div>
        )}
      </div>

      <DnsManagerRecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        zoneName={domain.name}
        mode={dialogMode}
        record={editingRecord}
        saving={saving}
        onSubmit={(input) => {
          if (dialogMode === 'create') {
            createMutation.mutate(input, {
              onSuccess: () => setDialogOpen(false),
            })
            return
          }
          if (!editingRecord) {
            return
          }
          updateMutation.mutate(
            { recordId: editingRecord.id, input },
            { onSuccess: () => setDialogOpen(false) },
          )
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
      >
        <DialogContent className="max-w-md gap-0 p-0">
          <div className="space-y-2 px-5 pt-5 pb-4">
            <DialogTitle className="text-[15px] font-semibold tracking-tight">
              Delete DNS record?
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              {deleteTarget ? (
                <>
                  Remove{' '}
                  <span className="font-medium text-foreground">
                    {deleteTarget.record_type}{' '}
                    {displayRecordName(deleteTarget.host, domain.name)}
                  </span>{' '}
                  from Porkbun. This cannot be undone.
                </>
              ) : null}
            </p>
          </div>
          <DialogFooter className="border-t px-5 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!deleteTarget || deleteMutation.isPending}
              onClick={() => {
                if (!deleteTarget) {
                  return
                }
                deleteMutation.mutate(deleteTarget.id, {
                  onSuccess: () => setDeleteTarget(null),
                })
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ArvanProxyStatus({ record }: { record: ArvanLiveDnsRecord }) {
  if (!supportsProxied(record.record_type)) {
    return <span className="text-xs text-muted-foreground">DNS only</span>
  }

  if (record.proxied) {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-medium"
        style={{ color: arvanBrandColor }}
      >
        <ArvanBrandIcon size="md" />
        Cloud
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <ArvanBrandIcon size="md" className="opacity-35" />
      DNS only
    </span>
  )
}

function ArvanDnsManagerWorkspace({
  domainId,
  domain,
}: {
  domainId: string
  domain: UnifiedDnsManagerDomain
}) {
  const { openRecord } = useEntityRecordPopup()
  const {
    data: records,
    isLoading: recordsLoading,
    isFetching,
    refetch,
    error,
  } = useArvanDnsRecords(domainId)
  const { createMutation, updateMutation, deleteMutation } =
    useArvanDnsRecordMutations(domainId)

  const [search, setSearch] = React.useState('')
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [dialogMode, setDialogMode] = React.useState<'create' | 'edit'>(
    'create',
  )
  const [editingRecord, setEditingRecord] = React.useState<
    ArvanLiveDnsRecord | undefined
  >(undefined)
  const [deleteTarget, setDeleteTarget] =
    React.useState<ArvanLiveDnsRecord | null>(null)
  const [switchingDomain, setSwitchingDomain] = React.useState(false)

  React.useEffect(() => {
    setSearch('')
    setSwitchingDomain(true)
  }, [domainId])

  React.useEffect(() => {
    if (!isFetching) {
      setSwitchingDomain(false)
    }
  }, [isFetching, domainId])

  const recordList = records ?? []

  const showRecordsSkeleton =
    recordsLoading || switchingDomain || (isFetching && recordList.length === 0)

  const filteredRecords = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return recordList
    }
    return recordList.filter((record) => {
      const haystack = [
        record.record_type,
        record.host,
        record.name,
        record.content,
        formatDnsTtl(record.ttl),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [recordList, search])

  const searchActive = search.trim().length > 0

  const {
    matchingServers,
    matchingDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({ query: search })

  const openCreate = () => {
    setDialogMode('create')
    setEditingRecord(undefined)
    setDialogOpen(true)
  }

  const openEdit = (record: ArvanLiveDnsRecord) => {
    setDialogMode('edit')
    setEditingRecord(record)
    setDialogOpen(true)
  }

  const saving =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {domain.name}
            </h2>
            <Badge variant="secondary" className="text-[10px] uppercase">
              {domain.status || 'unknown'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Live DNS records from Arvan Cloud
            {domain.account_email ? (
              <>
                {' '}
                ·{' '}
                <Link
                  {...entityRecordRoute(
                    domain.accountSectionId,
                    domain.accountId,
                  )}
                  className="hover:underline"
                  style={{ color: arvanBrandColor }}
                >
                  {domain.account_email}
                </Link>
              </>
            ) : null}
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
          <Button type="button" size="sm" onClick={openCreate}>
            <IconPlus className="size-4" />
            Add record
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search records, servers, domains, or IPs…"
              className="h-8 pl-8 text-xs"
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {showRecordsSkeleton ? (
              <Skeleton className="inline-block h-3 w-16" />
            ) : (
              <>
                {filteredRecords.length} record
                {filteredRecords.length === 1 ? '' : 's'}
              </>
            )}
          </p>
        </div>

        {error ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <p className="max-w-lg text-sm text-destructive">
              {formatApiErrorMessage(error)}
            </p>
            {domain.accountId ? (
              <Button asChild variant="outline" size="sm">
                <Link
                  {...entityRecordRoute(
                    domain.accountSectionId,
                    domain.accountId,
                  )}
                >
                  Open Arvan account
                </Link>
              </Button>
            ) : null}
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
        ) : showRecordsSkeleton ? (
          <DnsManagerRecordsSkeleton />
        ) : filteredRecords.length === 0 ? (
          searchActive && fallbackFetching ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Searching SelfOS servers, domains, and IPs…
            </div>
          ) : hasFallbackResults ? (
            <ManagerSearchFallback
              servers={matchingServers}
              domains={matchingDomains}
              description="No DNS records matched. These SelfOS servers and domains match your search instead."
            />
          ) : (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              {recordList.length === 0
                ? 'No DNS records for this domain yet.'
                : searchActive
                  ? 'No records, servers, domains, or IPs match your search.'
                  : 'No records match your search.'}
            </div>
          )
        ) : (
          <div
            className={cn(
              'relative',
              isFetching && !switchingDomain && 'opacity-70',
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[5.5rem]">Type</TableHead>
                  <TableHead className="min-w-[10rem]">Name</TableHead>
                  <TableHead>Content</TableHead>
                  <TableHead className="w-[7rem]">Cloud</TableHead>
                  <TableHead className="w-[5.5rem]">TTL</TableHead>
                  <TableHead className="w-[3rem]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {record.record_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[14rem]">
                      <div className="truncate font-medium">
                        {formatDnsHost(record.host)}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {displayRecordName(record.host, domain.name)}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[18rem]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div className="truncate font-mono text-xs">
                          {record.content}
                        </div>
                        {record.server_id ? (
                          <Link
                            {...entityRecordRoute('servers', record.server_id)}
                            title={
                              record.server_name
                                ? `Server: ${record.server_name} · Alt+click to preview`
                                : 'Linked server · Alt+click to preview'
                            }
                            className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                            onClick={(event) => {
                              if (event.altKey) {
                                event.preventDefault()
                                event.stopPropagation()
                                openRecord('servers', record.server_id!)
                              }
                            }}
                            onKeyDown={(event) => {
                              if (event.altKey && event.key === 'Enter') {
                                event.preventDefault()
                                event.stopPropagation()
                                openRecord('servers', record.server_id!)
                              }
                            }}
                          >
                            <IconServer className="size-3.5" stroke={1.75} />
                            <span className="sr-only">
                              {record.server_name
                                ? `Open server ${record.server_name}`
                                : 'Open linked server'}
                            </span>
                          </Link>
                        ) : null}
                      </div>
                      {record.priority != null ? (
                        <div className="text-xs text-muted-foreground">
                          Priority {record.priority}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <ArvanProxyStatus record={record} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDnsTtl(record.ttl)}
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
                            <span className="sr-only">Record actions</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => openEdit(record)}>
                            <IconPencil className="size-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setDeleteTarget(record)}
                          >
                            <IconTrash className="size-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {isFetching && !switchingDomain ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 animate-pulse bg-background/20"
              />
            ) : null}
          </div>
        )}
      </div>

      <DnsManagerRecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        zoneName={domain.name}
        mode={dialogMode}
        record={editingRecord}
        saving={saving}
        onSubmit={(input) => {
          if (dialogMode === 'create') {
            createMutation.mutate(input, {
              onSuccess: () => setDialogOpen(false),
            })
            return
          }
          if (!editingRecord) {
            return
          }
          updateMutation.mutate(
            { recordId: editingRecord.id, input },
            { onSuccess: () => setDialogOpen(false) },
          )
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
      >
        <DialogContent className="max-w-md gap-0 p-0">
          <div className="space-y-2 px-5 pt-5 pb-4">
            <DialogTitle className="text-[15px] font-semibold tracking-tight">
              Delete DNS record?
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              {deleteTarget ? (
                <>
                  Remove{' '}
                  <span className="font-medium text-foreground">
                    {deleteTarget.record_type}{' '}
                    {displayRecordName(deleteTarget.host, domain.name)}
                  </span>{' '}
                  from Arvan Cloud. This cannot be undone.
                </>
              ) : null}
            </p>
          </div>
          <DialogFooter className="border-t px-5 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!deleteTarget || deleteMutation.isPending}
              onClick={() => {
                if (!deleteTarget) {
                  return
                }
                deleteMutation.mutate(deleteTarget.id, {
                  onSuccess: () => setDeleteTarget(null),
                })
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function DnsManagerWorkspace({ domainId }: DnsManagerWorkspaceProps) {
  const { data: cloudflareDomains = [], isLoading: cloudflareLoading } =
    useCloudflareDnsDomains()
  const { data: porkbunDomains = [], isLoading: porkbunLoading } =
    usePorkbunDnsDomains()
  const { data: arvanDomains = [], isLoading: arvanLoading } =
    useArvanDnsDomains()

  const domains = React.useMemo(
    () => mergeDnsManagerDomains(cloudflareDomains, porkbunDomains, arvanDomains),
    [cloudflareDomains, porkbunDomains, arvanDomains],
  )

  const domain = domains.find((entry) => entry.id === domainId)
  const domainsLoading = cloudflareLoading || porkbunLoading || arvanLoading

  if (domainsLoading) {
    return (
      <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
        <DnsManagerWorkspaceHeaderSkeleton />
        <div className="rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <Skeleton className="h-8 w-full max-w-xs" />
            <Skeleton className="h-4 w-16" />
          </div>
          <DnsManagerRecordsSkeleton />
        </div>
      </div>
    )
  }

  if (!domain) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">Domain not found</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          This domain is not linked to Cloudflare, Porkbun, or Arvan, or no
          longer exists in SelfOS.
        </p>
      </div>
    )
  }

  if (domain.provider === 'porkbun') {
    return <PorkbunDnsManagerWorkspace domainId={domainId} domain={domain} />
  }

  if (domain.provider === 'arvan') {
    return <ArvanDnsManagerWorkspace domainId={domainId} domain={domain} />
  }

  return <CloudflareDnsManagerWorkspace domainId={domainId} domain={domain} />
}