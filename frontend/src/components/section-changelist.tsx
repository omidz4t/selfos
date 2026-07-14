import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { IconPlugConnected, IconPlus, IconSearch } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { useHetznerAccountSync } from '@/hooks/use-hetzner-account-sync'
import { useLinodeAccountSync } from '@/hooks/use-linode-account-sync'
import { useAzureAccountSync } from '@/hooks/use-azure-account-sync'
import { useArvanAccountSync } from '@/hooks/use-arvan-account-sync'
import { useOvhAccountSync } from '@/hooks/use-ovh-account-sync'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import { apiGet } from '@/lib/api'
import { SSH_TEST_DOCKER, SSH_TEST_DOCKER_NAME } from '@/lib/ssh-ws'
import { formatCellValue, listColumns, recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { useDomainGroupBy } from '@/hooks/use-domain-group-by'
import { useServerAccessGroupBy } from '@/hooks/use-server-access-group-by'
import { useServerGroupBy } from '@/hooks/use-server-group-by'
import { useTagAssignmentGroupBy } from '@/hooks/use-tag-assignment-group-by'
import { useViewMode } from '@/hooks/use-view-mode'
import {
  assignmentsByRecordId,
  useSectionTagAssignments,
} from '@/hooks/use-section-tag-assignments'
import { AddModal } from '@/components/add-modal'
import { BlobAddModal } from '@/components/blob-add-modal'
import { BlobReferenceSectionCards } from '@/components/blob-reference-section-cards'
import { BlobSectionCards } from '@/components/blob-section-cards'
import { CloudflareAccountDeleteDialog } from '@/components/cloudflare-account-delete-dialog'
import { CloudflareAccountSectionCards } from '@/components/cloudflare-account-section-cards'
import { CloudflareAccountWizard } from '@/components/cloudflare-account-wizard'
import { PorkbunAccountDeleteDialog } from '@/components/porkbun-account-delete-dialog'
import { PorkbunAccountSectionCards } from '@/components/porkbun-account-section-cards'
import { PorkbunAccountWizard } from '@/components/porkbun-account-wizard'
import { HetznerAccountSectionCards } from '@/components/hetzner-account-section-cards'
import { HetznerAccountWizard } from '@/components/hetzner-account-wizard'
import { LinodeAccountSectionCards } from '@/components/linode-account-section-cards'
import { LinodeAccountWizard } from '@/components/linode-account-wizard'
import { AzureAccountSectionCards } from '@/components/azure-account-section-cards'
import { AzureAccountWizard } from '@/components/azure-account-wizard'
import { ArvanAccountSectionCards } from '@/components/arvan-account-section-cards'
import { ArvanAccountWizard } from '@/components/arvan-account-wizard'
import { OvhAccountSectionCards } from '@/components/ovh-account-section-cards'
import { OvhAccountWizard } from '@/components/ovh-account-wizard'
import { ServerAddModal } from '@/components/server-add-modal'
import { DomainGroupByToggle } from '@/components/domain-group-by-toggle'
import { DomainSectionView } from '@/components/domain-section-view'
import { ServerGroupByToggle } from '@/components/server-group-by-toggle'
import { ServerSectionCards } from '@/components/server-section-cards'
import { ServerSectionView } from '@/components/server-section-view'
import { ServerAccessGroupByToggle } from '@/components/server-access-group-by-toggle'
import { ServerAccessSectionView } from '@/components/server-access-section-view'
import { ServerSystemdUnitsSectionView } from '@/components/server-systemd-units-section-view'
import { ExchangeRatesSectionView } from '@/components/exchange-rates-section-view'
import { PayoutSectionCards } from '@/components/payout-section-cards'
import { SubscriptionSectionCards } from '@/components/subscription-section-cards'
import { WalletSectionCards } from '@/components/wallet-section-cards'
import { RecordContextMenu } from '@/components/record-context-menu'
import { ProviderAccountSectionCards } from '@/components/provider-account-section-cards'
import { ProviderFetchAllButton } from '@/components/provider-fetch-all-button'
import { WebsiteFetchAllButton } from '@/components/website-fetch-all-button'
import { WebsiteSectionCards } from '@/components/website-section-cards'
import { PeopleSectionCards } from '@/components/people-section-cards'
import { ProjectSectionCards } from '@/components/project-section-cards'
import { PersonKeySectionCards } from '@/components/person-key-section-cards'
import { ProviderSectionCards } from '@/components/provider-section-cards'
import { SectionRecordCards } from '@/components/section-record-cards'

import { isEntityId } from '@/lib/entity-id'
import {
  entityRecordRoute,
  sectionForTaggableType,
  supportsEntityRecordPage,
} from '@/lib/entity-record-route'
import { TagAssignmentGroupByToggle } from '@/components/tag-assignment-group-by-toggle'
import { TagAssignmentGroups } from '@/components/tag-assignment-groups'
import { TagSectionCards } from '@/components/tag-section-cards'
import { ViewModeToggle } from '@/components/view-mode-toggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type SectionChangelistProps = {
  section: Section
  addOpen?: boolean
  onAddOpenChange?: (open: boolean) => void
}

export function SectionChangelist({
  section,
  addOpen = false,
  onAddOpenChange,
}: SectionChangelistProps) {
  const [search, setSearch] = React.useState('')
  const [deleteCloudflareAccount, setDeleteCloudflareAccount] = React.useState<{
    id: string
    label: string
  } | null>(null)
  const [deletePorkbunAccount, setDeletePorkbunAccount] = React.useState<{
    id: string
    label: string
  } | null>(null)
  const [viewMode, setViewMode] = useViewMode(`selfos-view-${section.id}`, 'cards')
  const [domainGroupBy, setDomainGroupBy] = useDomainGroupBy('dns-manager')
  const [serverGroupBy, setServerGroupBy] = useServerGroupBy('server')
  const [serverAccessGroupBy, setServerAccessGroupBy] =
    useServerAccessGroupBy('server')
  const [tagAssignmentGroupBy, setTagAssignmentGroupBy] =
    useTagAssignmentGroupBy('entity')
  const navigate = useNavigate()
  const openSshSession = useOpenSshSession()
  const { openRecord } = useEntityRecordPopup()
  const { sync: syncHetznerAccount, syncingAccountId: syncingHetznerAccountId } =
    useHetznerAccountSync()
  const { sync: syncLinodeAccount, syncingAccountId: syncingLinodeAccountId } =
    useLinodeAccountSync()
  const { sync: syncOvhAccount, syncingAccountId: syncingOvhAccountId } =
    useOvhAccountSync()
  const { sync: syncArvanAccount, syncingAccountId: syncingArvanAccountId } =
    useArvanAccountSync()
  const { sync: syncAzureAccount, syncingAccountId: syncingAzureAccountId } =
    useAzureAccountSync()

  const handleViewRecord = React.useCallback(
    (
      row: Record<string, unknown>,
      event?: { altKey?: boolean; preventDefault?: () => void; stopPropagation?: () => void },
    ) => {
      if (!supportsEntityRecordPage(section.id)) {
        return
      }

      const id =
        typeof row.id === 'string' ? row.id : String(row.id ?? '')
      if (!isEntityId(id)) {
        return
      }

      // Alt+click → preview modal; plain click → full detail page.
      if (event?.altKey) {
        event.preventDefault?.()
        event.stopPropagation?.()
        openRecord(section.id, id)
        return
      }

      navigate(entityRecordRoute(section.id, id))
    },
    [navigate, openRecord, section.id],
  )

  const handleViewTaggedEntity = React.useCallback(
    (assignment: TagAssignment) => {
      const targetSection = sectionForTaggableType(assignment.taggable_type)
      if (!targetSection) {
        return
      }

      navigate(entityRecordRoute(targetSection.id, assignment.taggable_id))
    },
    [navigate],
  )

  React.useEffect(() => {
    setSearch('')
  }, [section.id])

  const { data: rows = [], error } = useQuery({
    queryKey: ['section-list', section.id],
    queryFn: () => apiGet<Record<string, unknown>[]>(section.path),
    staleTime: 30_000,
  })

  const {
    data: sectionAssignments = [],
    isLoading: sectionAssignmentsLoading,
  } = useSectionTagAssignments(section.taggableType)

  const assignmentMap = React.useMemo(
    () => assignmentsByRecordId(sectionAssignments),
    [sectionAssignments],
  )

  const columnKeys = React.useMemo(
    () => listColumns(rows),
    [rows.length, rows[0] ? Object.keys(rows[0]).sort().join('|') : ''],
  )

  const columns = React.useMemo(() => {
    const defs: ColumnDef<Record<string, unknown>>[] = columnKeys.map((key) => ({
      accessorKey: key,
      header: key.replace(/_/g, ' '),
      cell: ({ row }) => formatCellValue(key, row.original[key]),
    }))

    return defs
  }, [columnKeys])

  const table = useReactTable({
    data: rows,
    columns,
    state: { globalFilter: search },
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: (row, _columnId, filterValue) => {
      const haystack = JSON.stringify(row.original).toLowerCase()
      return haystack.includes(String(filterValue).toLowerCase())
    },
  })

  const filteredRows = table
    .getRowModel()
    .rows.map((row) => row.original)

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full max-w-sm items-center gap-1">
          <div className="relative min-w-0 flex-1">
            <IconSearch className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${section.title.toLowerCase()}…`}
              className="pl-8"
            />
          </div>
          {section.id === 'providers' ? (
            <ProviderFetchAllButton rows={rows} />
          ) : section.id === 'websites' ? (
            <WebsiteFetchAllButton rows={rows} />
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {section.id === 'servers' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                openSshSession(SSH_TEST_DOCKER_NAME, SSH_TEST_DOCKER)
              }
            >
              <IconPlugConnected className="size-4" />
              {SSH_TEST_DOCKER_NAME}
            </Button>
          ) : null}
          {section.id === 'domains' ? (
            <DomainGroupByToggle
              value={domainGroupBy}
              onChange={setDomainGroupBy}
            />
          ) : null}
          {section.id === 'servers' ? (
            <ServerGroupByToggle
              value={serverGroupBy}
              onChange={setServerGroupBy}
            />
          ) : null}
          {section.id === 'server-access' ? (
            <ServerAccessGroupByToggle
              value={serverAccessGroupBy}
              onChange={setServerAccessGroupBy}
            />
          ) : null}
          {section.id === 'tag-assignments' ? (
            <TagAssignmentGroupByToggle
              value={tagAssignmentGroupBy}
              onChange={setTagAssignmentGroupBy}
            />
          ) : null}
          {section.id !== 'tags' &&
          section.id !== 'tag-assignments' &&
          section.id !== 'blob-references' &&
          section.id !== 'domains' &&
          section.id !== 'exchange-rates' &&
          section.id !== 'server-access' &&
          section.id !== 'server-systemd-units' ? (
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          ) : null}
          <Button type="button" onClick={() => onAddOpenChange?.(true)}>
            <IconPlus className="size-4" />
            Add {section.id === 'blobs' ? 'blob' : section.title}
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Failed to load records: {(error as Error).message}
        </div>
      ) : section.id === 'tags' ? (
        <TagSectionCards
          rows={filteredRows}
          section={section}
          onViewRecord={handleViewRecord}
        />
      ) : section.id === 'blob-references' ? (
        <BlobReferenceSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : section.id === 'tag-assignments' ? (
        <TagAssignmentGroups
          assignments={rows as unknown as TagAssignment[]}
          groupBy={tagAssignmentGroupBy}
          search={search}
          onViewEntity={handleViewTaggedEntity}
        />
      ) : section.id === 'domains' ? (
        <DomainSectionView
          domains={rows}
          section={section}
          groupBy={domainGroupBy}
          search={search}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : section.id === 'exchange-rates' ? (
        <ExchangeRatesSectionView
          rates={rows}
          section={section}
          search={search}
          onViewRecord={handleViewRecord}
        />
      ) : section.id === 'server-systemd-units' ? (
        <ServerSystemdUnitsSectionView
          units={rows}
          section={section}
          search={search}
          onViewRecord={handleViewRecord}
        />
      ) : section.id === 'server-access' ? (
        <ServerAccessSectionView
          accessRows={rows}
          section={section}
          groupBy={serverAccessGroupBy}
          search={search}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'providers' ? (
        <ProviderSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'websites' ? (
        <WebsiteSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'provider-accounts' ? (
        <ProviderAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'servers' ? (
        serverGroupBy === 'provider' ? (
          <ServerSectionView
            servers={rows}
            section={section}
            groupBy={serverGroupBy}
            search={search}
            assignmentMap={assignmentMap}
            assignmentsLoading={sectionAssignmentsLoading}
            onViewRecord={handleViewRecord}
          />
        ) : (
          <ServerSectionCards
            rows={filteredRows}
            section={section}
            assignmentMap={assignmentMap}
            assignmentsLoading={sectionAssignmentsLoading}
            onViewRecord={handleViewRecord}
          />
        )
      ) : viewMode === 'cards' && section.id === 'cloudflare-accounts' ? (
        <CloudflareAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'porkbun-accounts' ? (
        <PorkbunAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'linode-accounts' ? (
        <LinodeAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'hetzner-accounts' ? (
        <HetznerAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'ovh-accounts' ? (
        <OvhAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'arvan-accounts' ? (
        <ArvanAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'azure-accounts' ? (
        <AzureAccountSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'people' ? (
        <PeopleSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'projects' ? (
        <ProjectSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'person-keys' ? (
        <PersonKeySectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'blobs' ? (
        <BlobSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'subscriptions' ? (
        <SubscriptionSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'payouts' ? (
        <PayoutSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' && section.id === 'wallets' ? (
        <WalletSectionCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : viewMode === 'cards' ? (
        <SectionRecordCards
          rows={filteredRows}
          section={section}
          assignmentMap={assignmentMap}
          assignmentsLoading={sectionAssignmentsLoading}
          onViewRecord={handleViewRecord}
        />
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length > 0 ? (
                table.getRowModel().rows.map((row) => {
                  const rawId = row.original.id
                  const recordId =
                    typeof rawId === 'string' ? rawId : String(rawId ?? '')
                  const validRecordId = isEntityId(recordId) ? recordId : null

                  return (
                  <RecordContextMenu
                    key={row.id}
                    section={section}
                    record={row.original}
                    onView={() => handleViewRecord(row.original)}
                    onSync={
                      section.id === 'hetzner-accounts' && validRecordId
                        ? () => {
                            if (syncingHetznerAccountId === validRecordId) {
                              return
                            }
                            syncHetznerAccount(validRecordId)
                          }
                        : section.id === 'linode-accounts' && validRecordId
                          ? () => {
                              if (syncingLinodeAccountId === validRecordId) {
                                return
                              }
                              syncLinodeAccount(validRecordId)
                            }
                          : section.id === 'ovh-accounts' && validRecordId
                            ? () => {
                                if (syncingOvhAccountId === validRecordId) {
                                  return
                                }
                                syncOvhAccount(validRecordId)
                              }
                            : section.id === 'arvan-accounts' && validRecordId
                              ? () => {
                                  if (syncingArvanAccountId === validRecordId) {
                                    return
                                  }
                                  syncArvanAccount(validRecordId)
                                }
                              : section.id === 'azure-accounts' && validRecordId
                              ? () => {
                                  if (syncingAzureAccountId === validRecordId) {
                                    return
                                  }
                                  syncAzureAccount(validRecordId)
                                }
                              : undefined
                    }
                    syncLabel={
                      section.id === 'hetzner-accounts' &&
                      validRecordId &&
                      syncingHetznerAccountId === validRecordId
                        ? 'Syncing…'
                        : section.id === 'hetzner-accounts' && validRecordId
                          ? 'Sync from Hetzner'
                          : section.id === 'linode-accounts' &&
                              validRecordId &&
                              syncingLinodeAccountId === validRecordId
                            ? 'Syncing…'
                            : section.id === 'linode-accounts' && validRecordId
                              ? 'Sync from Linode'
                              : section.id === 'ovh-accounts' &&
                                  validRecordId &&
                                  syncingOvhAccountId === validRecordId
                                ? 'Syncing…'
                                : section.id === 'ovh-accounts' && validRecordId
                                  ? 'Sync from OVH'
                                  : section.id === 'arvan-accounts' &&
                                      validRecordId &&
                                      syncingArvanAccountId === validRecordId
                                    ? 'Syncing…'
                                    : section.id === 'arvan-accounts' &&
                                        validRecordId
                                      ? 'Sync from Arvan'
                                      : section.id === 'azure-accounts' &&
                                      validRecordId &&
                                      syncingAzureAccountId === validRecordId
                                    ? 'Syncing…'
                                    : section.id === 'azure-accounts' &&
                                        validRecordId
                                      ? 'Sync from Azure'
                                      : undefined
                    }
                    onDelete={
                      section.id === 'cloudflare-accounts' && validRecordId
                        ? () =>
                            setDeleteCloudflareAccount({
                              id: validRecordId,
                              label: recordTitle(row.original),
                            })
                        : section.id === 'porkbun-accounts' && validRecordId
                          ? () =>
                              setDeletePorkbunAccount({
                                id: validRecordId,
                                label: recordTitle(row.original),
                              })
                          : undefined
                    }
                    assignments={
                      validRecordId
                        ? (assignmentMap.get(validRecordId) ?? [])
                        : undefined
                    }
                    assignmentsLoading={sectionAssignmentsLoading}
                  >
                    <TableRow
                      className="cursor-pointer"
                      title="Click to open · Alt+click to preview"
                      onClick={(event) =>
                        handleViewRecord(row.original, event)
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </RecordContextMenu>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No records found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {section.id === 'cloudflare-accounts' ? (
        <>
          <CloudflareAccountDeleteDialog
            open={deleteCloudflareAccount !== null}
            onOpenChange={(open) => {
              if (!open) {
                setDeleteCloudflareAccount(null)
              }
            }}
            accountId={deleteCloudflareAccount?.id ?? null}
            accountLabel={deleteCloudflareAccount?.label ?? ''}
          />
          <CloudflareAccountWizard
            open={addOpen}
            onOpenChange={(open) => onAddOpenChange?.(open)}
          />
        </>
      ) : section.id === 'porkbun-accounts' ? (
        <>
          <PorkbunAccountDeleteDialog
            open={deletePorkbunAccount !== null}
            onOpenChange={(open) => {
              if (!open) {
                setDeletePorkbunAccount(null)
              }
            }}
            accountId={deletePorkbunAccount?.id ?? null}
            accountLabel={deletePorkbunAccount?.label ?? ''}
          />
          <PorkbunAccountWizard
            open={addOpen}
            onOpenChange={(open) => onAddOpenChange?.(open)}
          />
        </>
      ) : section.id === 'linode-accounts' ? (
        <LinodeAccountWizard
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : section.id === 'hetzner-accounts' ? (
        <HetznerAccountWizard
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : section.id === 'ovh-accounts' ? (
        <OvhAccountWizard
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : section.id === 'arvan-accounts' ? (
        <ArvanAccountWizard
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : section.id === 'azure-accounts' ? (
        <AzureAccountWizard
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : section.id === 'servers' ? (
        <ServerAddModal
          section={section}
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : section.id === 'blobs' ? (
        <BlobAddModal
          section={section}
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      ) : (
        <AddModal
          section={section}
          open={addOpen}
          onOpenChange={(open) => onAddOpenChange?.(open)}
        />
      )}
    </div>
  )
}