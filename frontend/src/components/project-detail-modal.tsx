import {
  IconGlobe,
  IconNetwork,
  IconServer,
  IconTag,
  IconUsers,
  type Icon,
} from '@tabler/icons-react'

import { useProjectDetail } from '@/hooks/use-project-detail'
import { entityIdFrom } from '@/lib/entity-id'
import { formatCellValue, recordTitle } from '@/form-builder/values'
import { EntityMiniCard } from '@/components/entity-mini-card'
import { Badge } from '@/components/ui/badge'
import { pastelAccentStyle } from '@/lib/app-colors'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
type ProjectDetailModalProps = {
  projectId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function SectionHeading({
  icon: Icon,
  title,
  count,
}: {
  icon: Icon
  title: string
  count: number
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-4 text-muted-foreground" />
      <h3 className="text-sm font-semibold">{title}</h3>
      <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
        {count}
      </Badge>
    </div>
  )
}

export function ProjectDetailModal({
  projectId,
  open,
  onOpenChange,
}: ProjectDetailModalProps) {
  const { data, error } = useProjectDetail(open ? projectId : null)

  const project = data?.project

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="z-[55] flex max-h-[min(90vh,820px)] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-[920px] dark:border-white/[0.08]"
        showCloseButton
      >
        <div className="border-b border-border/60 px-6 py-4 pr-12">
          <DialogTitle className="text-[15px] font-semibold tracking-tight">
            {project ? recordTitle(project) : 'Project'}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {project
              ? `Servers, people, domains, DNS records, services, and tags in this project`
              : 'Loading project contents…'}
          </DialogDescription>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error ? (
            <p className="text-sm text-destructive">
              Failed to load project: {(error as Error).message}
            </p>
          ) : data && project ? (
            <div className="space-y-6">
              <div className="rounded-lg border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{String(project.status ?? 'unknown')}</Badge>
                  {project.id !== undefined ? (
                    <Badge variant="outline">#{String(project.id)}</Badge>
                  ) : null}
                </div>
                {project.description ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {String(project.description)}
                  </p>
                ) : null}
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {(['start_date', 'end_date', 'notes'] as const).map((key) =>
                    project[key] ? (
                      <div key={key} className="text-xs">
                        <span className="text-muted-foreground capitalize">
                          {key.replace(/_/g, ' ')}:{' '}
                        </span>
                        <span className="font-medium">
                          {formatCellValue(key, project[key])}
                        </span>
                      </div>
                    ) : null,
                  )}
                </div>
              </div>

              <section className="space-y-3">
                <SectionHeading
                  icon={IconServer}
                  title="Servers"
                  count={data.servers.length}
                />
                {data.servers.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {data.servers.map((server) => {
                      const serverId = entityIdFrom(server.id)
                      const services = serverId
                        ? (data.servicesByServer[serverId] ?? [])
                        : []
                      return (
                        <div key={String(server.id)} className="space-y-2">
                          <EntityMiniCard
                            record={server}
                            badge={server._linkRole ? String(server._linkRole) : undefined}
                            fields={[
                              { key: 'hostname' },
                              { key: 'ipv4' },
                              { key: 'region' },
                              { key: 'status' },
                            ]}
                          />
                          {services.length > 0 ? (
                            <div className="grid gap-2 pl-2 sm:grid-cols-1">
                              {services.map((service) => (
                                <EntityMiniCard
                                  key={String(service.id)}
                                  record={service}
                                  subtitle="Service"
                                  fields={[
                                    { key: 'service_name', label: 'service' },
                                    { key: 'version' },
                                    {
                                      key: 'is_running',
                                      label: 'running',
                                    },
                                  ]}
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No servers linked to this project.
                  </p>
                )}
              </section>

              <section className="space-y-3">
                <SectionHeading
                  icon={IconUsers}
                  title="People"
                  count={data.people.length}
                />
                {data.people.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.people.map((person) => (
                      <EntityMiniCard
                        key={String(person.id)}
                        record={person}
                        badge={
                          person._linkRole ? String(person._linkRole) : undefined
                        }
                        fields={[
                          { key: 'email' },
                          { key: 'phone' },
                          { key: 'status' },
                        ]}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No people linked to this project.
                  </p>
                )}
              </section>

              <section className="space-y-3">
                <SectionHeading
                  icon={IconGlobe}
                  title="Domains"
                  count={data.domains.length}
                />
                {data.domains.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.domains.map((domain) => (
                      <EntityMiniCard
                        key={String(domain.id)}
                        record={domain}
                        badge={
                          domain._linkRole ? String(domain._linkRole) : undefined
                        }
                        fields={[
                          { key: 'status' },
                          { key: 'expiry_date', label: 'expires' },
                          { key: 'dns_provider', label: 'dns' },
                        ]}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No domains linked to this project.
                  </p>
                )}
              </section>

              <section className="space-y-3">
                <SectionHeading
                  icon={IconNetwork}
                  title="DNS records"
                  count={data.dnsRecords.length}
                />
                {data.dnsRecords.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {data.dnsRecords.map((record) => (
                      <EntityMiniCard
                        key={String(record.id)}
                        record={record}
                        badge={
                          record._linkRole ? String(record._linkRole) : undefined
                        }
                        fields={[
                          { key: 'record_type', label: 'type' },
                          { key: 'host' },
                          { key: 'value' },
                        ]}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No DNS records linked to this project.
                  </p>
                )}
              </section>

              <section className="space-y-3">
                <SectionHeading
                  icon={IconTag}
                  title="Tags"
                  count={data.tags.length}
                />
                {data.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {data.tags.map((tag) => (
                      <Badge
                        key={String(tag.id)}
                        variant="secondary"
                        style={pastelAccentStyle(
                          tag.color ? String(tag.color) : undefined,
                        )}
                      >
                        {String(tag.name ?? tag.id)}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No tags on this project.
                  </p>
                )}
              </section>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end border-t border-border/60 bg-muted/20 px-6 py-3">
          <Button
            type="button"
            variant="ghost"
            className="h-8 px-3 text-[13px]"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}