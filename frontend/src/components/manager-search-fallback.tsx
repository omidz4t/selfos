import { Link } from '@tanstack/react-router'
import { IconGlobe, IconMapPin, IconServer } from '@tabler/icons-react'

import { recordTitle } from '@/form-builder/values'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import type { DnsManagerDomain } from '@/lib/cloudflare-dns-api'

import { entityIdFrom } from '@/lib/entity-id'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { serverHasMapPoint } from '@/lib/manager-server-search'
import {
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type ManagerSearchFallbackProps = {
  servers?: Record<string, unknown>[]
  domains?: DnsManagerDomain[]
  title?: string
  description?: string
  compact?: boolean
}

export function ManagerSearchFallback({
  servers = [],
  domains = [],
  title = 'Matching in SelfOS',
  description = 'No live results matched your search. These SelfOS records match instead.',
  compact = false,
}: ManagerSearchFallbackProps) {
  const { openRecord } = useEntityRecordPopup()

  if (servers.length === 0 && domains.length === 0) {
    return null
  }

  return (
    <div className={compact ? 'space-y-3 px-2 py-3' : 'space-y-4 px-4 py-8'}>
      <div className="space-y-1 text-center sm:text-left">
        <p
          className={
            compact
              ? 'text-xs font-medium text-foreground'
              : 'text-sm font-medium text-foreground'
          }
        >
          {title}
        </p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>

      {servers.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
            Servers
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[10rem]">Server</TableHead>
                {!compact ? <TableHead>IPv4</TableHead> : null}
                {!compact ? (
                  <TableHead className="w-[6.5rem]">Region</TableHead>
                ) : null}
                {!compact ? (
                  <TableHead className="w-[6.5rem]">Status</TableHead>
                ) : null}
                <TableHead className="w-[5rem] text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {servers.map((server) => {
                const serverId = entityIdFrom(server.id)
                const status =
                  typeof server.status === 'string' ? server.status : 'unknown'
                const ipv4 =
                  typeof server.ipv4 === 'string' ? server.ipv4.trim() : ''
                const region =
                  typeof server.region === 'string' ? server.region : '—'
                const onMap = serverHasMapPoint(server)

                return (
                  <TableRow key={String(server.id)}>
                    <TableCell className="max-w-[14rem]">
                      <div className="truncate font-medium">
                        {recordTitle(server)}
                      </div>
                      {server.linode_instance_id ? (
                        <div className="truncate font-mono text-xs text-muted-foreground">
                          Linode {String(server.linode_instance_id)}
                        </div>
                      ) : null}
                      {compact && ipv4 ? (
                        <div className="truncate font-mono text-[10px] text-muted-foreground">
                          {ipv4}
                        </div>
                      ) : null}
                    </TableCell>
                    {!compact ? (
                      <TableCell className="font-mono text-xs">
                        {ipv4 || '—'}
                      </TableCell>
                    ) : null}
                    {!compact ? (
                      <TableCell className="text-xs text-muted-foreground">
                        {region}
                      </TableCell>
                    ) : null}
                    {!compact ? (
                      <TableCell>
                        <Badge
                          variant={serverStatusVariant(status)}
                          className="text-[10px] capitalize"
                        >
                          {serverStatusLabel(status)}
                        </Badge>
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        {serverId ? (
                          <Link
                            {...entityRecordRoute('servers', serverId)}
                            title="Open server · Alt+click to preview"
                            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            onClick={(event) => {
                              if (event.altKey) {
                                event.preventDefault()
                                event.stopPropagation()
                                openRecord('servers', serverId)
                              }
                            }}
                            onKeyDown={(event) => {
                              if (event.altKey && event.key === 'Enter') {
                                event.preventDefault()
                                event.stopPropagation()
                                openRecord('servers', serverId)
                              }
                            }}
                          >
                            <IconServer className="size-4" stroke={1.75} />
                            <span className="sr-only">Open server</span>
                          </Link>
                        ) : null}
                        {onMap && serverId ? (
                          <Link
                            to="/"
                            search={{ mapServer: serverId }}
                            title="Show on dashboard map"
                            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <IconMapPin className="size-4" stroke={1.75} />
                            <span className="sr-only">Show on dashboard map</span>
                          </Link>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      ) : null}

      {domains.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
            Domains
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Domain</TableHead>
                {!compact ? (
                  <TableHead className="w-[6.5rem]">Status</TableHead>
                ) : null}
                <TableHead className="w-[5rem] text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {domains.map((domain) => (
                <TableRow key={domain.id}>
                  <TableCell className="max-w-[14rem]">
                    <div className="truncate font-medium">{domain.name}</div>
                    {domain.account_email ? (
                      <div className="truncate text-xs text-muted-foreground">
                        {domain.account_email}
                      </div>
                    ) : null}
                  </TableCell>
                  {!compact ? (
                    <TableCell>
                      <Badge variant="secondary" className="text-[10px] uppercase">
                        {domain.status || 'unknown'}
                      </Badge>
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        to="/domains/dns-manager/$domainId"
                        params={{ domainId: domain.id }}
                        title="Open in DNS Manager"
                        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <IconGlobe className="size-4" stroke={1.75} />
                        <span className="sr-only">Open in DNS Manager</span>
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </div>
  )
}