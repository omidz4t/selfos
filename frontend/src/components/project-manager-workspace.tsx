import { Link } from '@tanstack/react-router'
import {
  IconExternalLink,
  IconGlobe,
  IconNetwork,
  IconServer,
  IconTag,
  IconUsers,
  type Icon,
} from '@tabler/icons-react'

import { EntityRecordLink } from '@/components/entity-record-link'
import { useProjectDetail, type ProjectDetail } from '@/hooks/use-project-detail'
import { entityIdFrom } from '@/lib/entity-id'
import { formatCellValue, recordTitle } from '@/form-builder/values'
import { projectColor } from '@/lib/project-color'
import {
  parseProjectManagerView,
  projectManagerViewMeta,
  type ProjectManagerViewId,
} from '@/lib/project-manager-views'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ProjectManagerWorkspaceProps = {
  projectId: string
  view: ProjectManagerViewId
}

function SectionHeading({
  icon: Icon,
  title,
  count,
}: {
  icon: Icon
  title: string
  count?: number
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-4 text-muted-foreground" stroke={1.75} />
      <h3 className="text-sm font-semibold">{title}</h3>
      {typeof count === 'number' ? (
        <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
          {count}
        </Badge>
      ) : null}
    </div>
  )
}

function LinkedCard({
  sectionId,
  recordId,
  record,
  badge,
  fields,
}: {
  sectionId: string
  recordId: string
  record: Record<string, unknown>
  badge?: string
  fields: Array<{ key: string; label?: string }>
}) {
  return (
    <EntityRecordLink
      sectionId={sectionId}
      recordId={recordId}
      title={`${recordTitle(record)} · Alt+click to preview`}
      className="block rounded-xl border border-border/60 bg-card/60 p-3 transition-colors hover:border-primary/30 hover:bg-muted/30"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-sm font-medium leading-snug">
          {recordTitle(record)}
        </div>
        {badge ? (
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            {badge}
          </Badge>
        ) : null}
      </div>
      <div className="mt-2 space-y-1">
        {fields.map(({ key, label }) => {
          const value = record[key]
          if (value === null || value === undefined || value === '') {
            return null
          }
          return (
            <div
              key={key}
              className="flex items-start justify-between gap-2 text-[11px]"
            >
              <span className="shrink-0 text-muted-foreground capitalize">
                {label ?? key.replace(/_/g, ' ')}
              </span>
              <span className="truncate text-right font-medium">
                {formatCellValue(key, value)}
              </span>
            </div>
          )
        })}
      </div>
    </EntityRecordLink>
  )
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border/70 px-6 py-12 text-center text-sm text-muted-foreground">
      No {label.toLowerCase()} linked to this project.
    </div>
  )
}

function OverviewCards({
  projectId,
  data,
}: {
  projectId: string
  data: ProjectDetail
}) {
  const cards = [
    {
      id: 'servers' as const,
      label: 'Servers',
      count: data.servers.length,
      icon: IconServer,
    },
    {
      id: 'people' as const,
      label: 'People',
      count: data.people.length,
      icon: IconUsers,
    },
    {
      id: 'domains' as const,
      label: 'Domains',
      count: data.domains.length,
      icon: IconGlobe,
    },
    {
      id: 'dns' as const,
      label: 'DNS records',
      count: data.dnsRecords.length,
      icon: IconNetwork,
    },
    {
      id: 'tags' as const,
      label: 'Tags',
      count: data.tags.length,
      icon: IconTag,
    },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <Link
            key={card.id}
            to="/projects/manager/$projectId"
            params={{ projectId }}
            search={{ view: card.id }}
            className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/50 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-muted/30"
          >
            <span className="flex size-10 items-center justify-center rounded-xl border border-border/60 bg-muted/40">
              <Icon className="size-5 text-muted-foreground" stroke={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{card.label}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {card.count} item{card.count === 1 ? '' : 's'}
              </span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}

export function ProjectManagerWorkspace({
  projectId,
  view,
}: ProjectManagerWorkspaceProps) {
  const { data, error, isLoading } = useProjectDetail(projectId)
  const project = data?.project
  const accent = projectColor(project)
  const activeView = parseProjectManagerView(view)
  const viewMeta = projectManagerViewMeta(activeView)

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">Could not load project</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {(error as Error).message}
        </p>
      </div>
    )
  }

  if (isLoading || !data || !project) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 py-4 lg:px-6">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-muted/60" />
        <div className="h-24 animate-pulse rounded-2xl bg-muted/40" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted/30" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 px-4 py-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden
              className="size-3 rounded-full"
              style={{ backgroundColor: accent }}
            />
            <h2 className="text-lg font-semibold tracking-tight">
              {recordTitle(project)}
            </h2>
            <Badge className="capitalize">
              {String(project.status ?? 'unknown')}
            </Badge>
            <span className="text-muted-foreground">·</span>
            <span className="text-sm font-medium text-muted-foreground">
              {viewMeta.label}
            </span>
          </div>
          {activeView === 'overview' && project.description ? (
            <p className="max-w-2xl text-sm text-muted-foreground">
              {String(project.description)}
            </p>
          ) : null}
        </div>
        <Button asChild size="sm" variant="outline" className="h-8 gap-1.5">
          <EntityRecordLink
            sectionId="projects"
            recordId={projectId}
            title="Open full record · Alt+click to preview"
          >
            <IconExternalLink className="size-3.5" />
            Full record
          </EntityRecordLink>
        </Button>
      </header>

      {activeView === 'overview' ? (
        <OverviewCards projectId={projectId} data={data} />
      ) : null}

      {activeView === 'servers' ? (
        <section className="space-y-3">
          <SectionHeading
            icon={IconServer}
            title="Servers"
            count={data.servers.length}
          />
          {data.servers.length === 0 ? (
            <EmptyState label="Servers" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.servers.map((server) => {
                const serverId = entityIdFrom(server.id)
                if (!serverId) return null
                const services = data.servicesByServer[serverId] ?? []
                return (
                  <div key={serverId} className="space-y-2">
                    <LinkedCard
                      sectionId="servers"
                      recordId={serverId}
                      record={server}
                      badge={
                        server._linkRole ? String(server._linkRole) : undefined
                      }
                      fields={[
                        { key: 'hostname' },
                        { key: 'ipv4' },
                        { key: 'region' },
                        { key: 'status' },
                      ]}
                    />
                    {services.length > 0 ? (
                      <div className="space-y-1.5 pl-2">
                        {services.map((service) => {
                          const serviceId = entityIdFrom(service.id)
                          if (!serviceId) return null
                          return (
                            <LinkedCard
                              key={serviceId}
                              sectionId="server-services"
                              recordId={serviceId}
                              record={service}
                              badge="Service"
                              fields={[
                                { key: 'service_name', label: 'service' },
                                { key: 'version' },
                                { key: 'is_running', label: 'running' },
                              ]}
                            />
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeView === 'people' ? (
        <section className="space-y-3">
          <SectionHeading
            icon={IconUsers}
            title="People"
            count={data.people.length}
          />
          {data.people.length === 0 ? (
            <EmptyState label="People" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.people.map((person) => {
                const personId = entityIdFrom(person.id)
                if (!personId) return null
                return (
                  <LinkedCard
                    key={personId}
                    sectionId="people"
                    recordId={personId}
                    record={person}
                    badge={
                      person._linkRole ? String(person._linkRole) : undefined
                    }
                    fields={[
                      { key: 'email' },
                      { key: 'role' },
                      { key: 'phone' },
                    ]}
                  />
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeView === 'domains' ? (
        <section className="space-y-3">
          <SectionHeading
            icon={IconGlobe}
            title="Domains"
            count={data.domains.length}
          />
          {data.domains.length === 0 ? (
            <EmptyState label="Domains" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.domains.map((domain) => {
                const domainId = entityIdFrom(domain.id)
                if (!domainId) return null
                return (
                  <LinkedCard
                    key={domainId}
                    sectionId="domains"
                    recordId={domainId}
                    record={domain}
                    badge={
                      domain._linkRole ? String(domain._linkRole) : undefined
                    }
                    fields={[
                      { key: 'registrar' },
                      { key: 'expiry_date', label: 'expiry' },
                      { key: 'status' },
                    ]}
                  />
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeView === 'dns' ? (
        <section className="space-y-3">
          <SectionHeading
            icon={IconNetwork}
            title="DNS records"
            count={data.dnsRecords.length}
          />
          {data.dnsRecords.length === 0 ? (
            <EmptyState label="DNS records" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.dnsRecords.map((record) => {
                const recordId = entityIdFrom(record.id)
                if (!recordId) return null
                return (
                  <LinkedCard
                    key={recordId}
                    sectionId="dns-records"
                    recordId={recordId}
                    record={record}
                    badge={
                      record._linkRole ? String(record._linkRole) : undefined
                    }
                    fields={[
                      { key: 'record_type', label: 'type' },
                      { key: 'name' },
                      { key: 'content', label: 'value' },
                    ]}
                  />
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeView === 'tags' ? (
        <section className="space-y-3">
          <SectionHeading icon={IconTag} title="Tags" count={data.tags.length} />
          {data.tags.length === 0 ? (
            <EmptyState label="Tags" />
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.tags.map((tag) => {
                const tagId = entityIdFrom(tag.id)
                if (!tagId) return null
                return (
                  <EntityRecordLink
                    key={tagId}
                    sectionId="tags"
                    recordId={tagId}
                    className={cn(
                      'inline-flex items-center rounded-full border border-border/60 bg-card px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary/30',
                    )}
                  >
                    {recordTitle(tag)}
                  </EntityRecordLink>
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeView === 'details' ? (
        <section className="space-y-4">
          <div className="rounded-2xl border border-border/60 bg-card/40 px-4 py-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  'name',
                  'status',
                  'start_date',
                  'end_date',
                  'description',
                  'notes',
                ] as const
              ).map((key) => (
                <div key={key} className="min-w-0">
                  <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    {key.replace(/_/g, ' ')}
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium break-words">
                    {project[key]
                      ? formatCellValue(key, project[key])
                      : '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ) : null}
    </div>
  )
}
