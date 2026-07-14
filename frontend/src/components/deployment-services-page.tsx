import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import {
  fetchDeployedServices,
  MANAGED_SERVICES_SERVER_LABEL,
} from '@/lib/deployment-api'
import { cn } from '@/lib/utils'

const SERVICE_CARD_WIDTH = 225
const SERVICE_CARD_HEIGHT = 180

function serviceHostLabel(hostname: string | null | undefined, ipv4: string | null | undefined) {
  if (hostname) {
    return hostname
  }
  if (ipv4) {
    return ipv4
  }
  return 'Deployed service'
}

export function DeploymentServicesPage() {
  const navigate = useNavigate()
  const servicesQuery = useQuery({
    queryKey: ['deployed-services'],
    queryFn: () => fetchDeployedServices(),
    refetchInterval: 30_000,
  })

  const services = servicesQuery.data ?? []

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">Deployed services</h2>
          <p className="text-sm text-muted-foreground">
            Live Madmail and Bedrud instances from completed deployments.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0"
          onClick={() => void servicesQuery.refetch()}
        >
          Refresh
        </Button>
      </div>

      {services.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-12 text-center">
          <p className="text-sm text-muted-foreground">No deployed services yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Completed deployments appear here once provisioning finishes.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/deploy">Start a deploy</Link>
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 flex-wrap gap-4">
          {services.map((service) => {
            const app = service.app
            const host = serviceHostLabel(
              service.domain,
              service.summary.ipv4,
            )

            return (
              <div
                key={service.jobId}
                role="button"
                tabIndex={0}
                style={{
                  width: SERVICE_CARD_WIDTH,
                  height: SERVICE_CARD_HEIGHT,
                  maxWidth: '100%',
                  flex: 'none',
                }}
                className="group relative flex h-[180px] w-[225px] max-w-full flex-none cursor-pointer flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-colors hover:border-primary/40 hover:bg-muted/20"
                onClick={() => {
                  void navigate({
                    to: '/deploy/services/$jobId',
                    params: { jobId: service.jobId },
                  })
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    void navigate({
                      to: '/deploy/services/$jobId',
                      params: { jobId: service.jobId },
                    })
                  }
                }}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50"
                />
                {app ? (
                  <app.icon
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08]',
                      app.accentClass,
                    )}
                    stroke={1}
                  />
                ) : null}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
                />

                <div className="relative z-10 flex min-h-0 flex-1 flex-col p-4">
                  <div className="space-y-1">
                    <p
                      className="text-sm font-semibold tracking-tight"
                      style={app ? { color: app.color } : undefined}
                    >
                      {app?.label ?? service.summary.app}
                    </p>
                    <p className="truncate text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                      {MANAGED_SERVICES_SERVER_LABEL}
                    </p>
                    <p className="truncate text-xs font-medium text-foreground">
                      {service.summary.server_label}
                    </p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {host}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}