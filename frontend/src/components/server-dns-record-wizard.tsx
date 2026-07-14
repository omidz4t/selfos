import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconBrandCloudflare,
  IconChevronLeft,
  IconLoader2,
  IconNetwork,
  IconPencil,
} from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  createLiveDnsRecord,
  fetchDnsManagerDomains,
  type DnsManagerDomain,
} from '@/lib/cloudflare-dns-api'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import {
  DNS_RECORD_TYPES,
  DNS_TTL_OPTIONS,
  emptyRecordFormState,
  recordFormToInput,
  supportsPriority,
  supportsProxied,
  type DnsRecordFormState,
} from '@/lib/dns-record-form'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type WizardView = 'picker' | 'manual' | 'cloudflare'
type CloudflareStep = 'domain' | 'record'

type ServerDnsRecordWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  serverId: string
  serverRecord: Record<string, unknown>
  onCreated: () => void
}

function serverIpv4(record: Record<string, unknown>): string {
  return String(record.ipv4 ?? '').trim()
}

function StepIndicator({
  steps,
  activeIndex,
}: {
  steps: { id: string; label: string }[]
  activeIndex: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
      {steps.map((step, index) => {
        const active = index <= activeIndex
        return (
          <React.Fragment key={step.id}>
            {index > 0 && (
              <div
                className={`h-px w-6 ${active ? 'bg-[#f38020]/60' : 'bg-border'}`}
              />
            )}
            <span
              className={
                index === activeIndex
                  ? 'font-medium text-[#f38020]'
                  : active
                    ? 'text-foreground/70'
                    : 'text-muted-foreground'
              }
            >
              {step.label}
            </span>
          </React.Fragment>
        )
      })}
    </div>
  )
}

function AddOptionCard({
  label,
  description,
  icon: Icon,
  accentClass,
  onSelect,
}: {
  label: string
  description: string
  icon: typeof IconNetwork
  accentClass?: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'group relative flex min-h-[8.4em] w-full flex-none flex-col justify-end overflow-hidden rounded-[1.25em] border bg-card px-[1.25em] pb-[1.25em] text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <Icon
        aria-hidden
        className={cn(
          'pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] h-[8.25em] w-[8.25em] text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
          accentClass,
        )}
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-1">
        <span className="font-medium tracking-tight">{label}</span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
    </button>
  )
}

function DomainOption({
  domain,
  selected,
  onSelect,
}: {
  domain: DnsManagerDomain
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'w-full rounded-lg border px-3 py-2.5 text-left transition-colors',
        selected
          ? 'border-[#f38020]/50 bg-[#f38020]/8'
          : 'border-border/70 bg-card/50 hover:border-[#f38020]/30 hover:bg-muted/40',
      )}
    >
      <div className="flex items-center gap-2">
        <CloudflareBrandIcon size="sm" />
        <span className="truncate font-medium">{domain.name}</span>
      </div>
      {domain.account_email ? (
        <p className="mt-1 truncate text-[11px] text-muted-foreground">
          {domain.account_email}
        </p>
      ) : null}
    </button>
  )
}

function DnsRecordForm({
  zoneName,
  form,
  onChange,
}: {
  zoneName: string
  form: DnsRecordFormState
  onChange: (next: DnsRecordFormState) => void
}) {
  const proxiedSupported = supportsProxied(form.record_type)
  const prioritySupported = supportsPriority(form.record_type)

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Zone <span className="font-medium text-foreground">{zoneName}</span>
      </p>

      <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="server-dns-record-type">Type</Label>
          <Select
            value={form.record_type}
            onValueChange={(value) =>
              onChange({
                ...form,
                record_type: value,
                proxied: supportsProxied(value) ? form.proxied : false,
              })
            }
          >
            <SelectTrigger id="server-dns-record-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DNS_RECORD_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="server-dns-record-host">Name</Label>
          <div className="flex items-center gap-2">
            <Input
              id="server-dns-record-host"
              value={form.host}
              onChange={(event) =>
                onChange({ ...form, host: event.target.value })
              }
              placeholder="@"
              className="min-w-0 flex-1"
            />
            <span className="shrink-0 text-xs text-muted-foreground">
              .{zoneName}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="server-dns-record-content">
          {form.record_type === 'MX' ? 'Mail server' : 'Content'}
        </Label>
        <Input
          id="server-dns-record-content"
          value={form.content}
          onChange={(event) =>
            onChange({ ...form, content: event.target.value })
          }
          placeholder={
            form.record_type === 'A'
              ? '192.0.2.1'
              : form.record_type === 'AAAA'
                ? '2001:db8::1'
                : 'Value'
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {prioritySupported ? (
          <div className="space-y-1.5">
            <Label htmlFor="server-dns-record-priority">Priority</Label>
            <Input
              id="server-dns-record-priority"
              type="number"
              min={0}
              value={form.priority}
              onChange={(event) =>
                onChange({ ...form, priority: event.target.value })
              }
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="server-dns-record-ttl">TTL</Label>
          <Select
            value={String(form.ttl)}
            onValueChange={(value) =>
              onChange({ ...form, ttl: Number.parseInt(value, 10) })
            }
          >
            <SelectTrigger id="server-dns-record-ttl" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DNS_TTL_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={String(option.value)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {proxiedSupported ? (
        <label className="flex items-center gap-2 rounded-md border border-border/70 px-3 py-2.5 text-sm">
          <Checkbox
            checked={form.proxied}
            onCheckedChange={(checked) =>
              onChange({ ...form, proxied: checked === true })
            }
          />
          <span className="flex items-center gap-1.5">
            <CloudflareBrandIcon size="md" />
            Proxy through Cloudflare
          </span>
        </label>
      ) : null}
    </div>
  )
}

export function ServerDnsRecordWizard({
  open,
  onOpenChange,
  serverId,
  serverRecord,
  onCreated,
}: ServerDnsRecordWizardProps) {
  const queryClient = useQueryClient()
  const dnsSection = findSection('dns-records')!
  const [view, setView] = React.useState<WizardView>('picker')
  const [cfStep, setCfStep] = React.useState<CloudflareStep>('domain')
  const [selectedDomainId, setSelectedDomainId] = React.useState('')
  const [domainSearch, setDomainSearch] = React.useState('')
  const [form, setForm] = React.useState<DnsRecordFormState>(
    emptyRecordFormState(),
  )

  const reset = React.useCallback(() => {
    setView('picker')
    setCfStep('domain')
    setSelectedDomainId('')
    setDomainSearch('')
    setForm(emptyRecordFormState())
  }, [])

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const { data: domains = [], isLoading: domainsLoading } = useQuery({
    queryKey: ['cloudflare-dns-domains'],
    queryFn: fetchDnsManagerDomains,
    enabled: open && view === 'cloudflare',
    staleTime: 30_000,
  })

  const filteredDomains = React.useMemo(() => {
    const query = domainSearch.trim().toLowerCase()
    if (!query) {
      return domains
    }
    return domains.filter((domain) => {
      const email = String(domain.account_email ?? '').toLowerCase()
      return domain.name.toLowerCase().includes(query) || email.includes(query)
    })
  }, [domainSearch, domains])

  const selectedDomain = React.useMemo(
    () => domains.find((domain) => domain.id === selectedDomainId),
    [domains, selectedDomainId],
  )

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!selectedDomain) {
        throw new Error('Select a domain first')
      }
      const input = recordFormToInput(form)
      return createLiveDnsRecord(selectedDomain.id, {
        ...input,
        server_id: serverId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'dns-records'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers', serverId],
      })
      notify.success('DNS record created on Cloudflare')
      onCreated()
      onOpenChange(false)
    },
    onError: (error: Error) => {
      notify.error(error.message || 'Failed to create DNS record')
    },
  })

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && createMutation.isPending) {
      return
    }
    onOpenChange(nextOpen)
  }

  const startCloudflare = () => {
    const ipv4 = serverIpv4(serverRecord)
    setForm(
      emptyRecordFormState({
        record_type: 'A',
        host: '@',
        content: ipv4,
        proxied: true,
      }),
    )
    setView('cloudflare')
    setCfStep('domain')
  }

  const handleCloudflareBack = () => {
    if (cfStep === 'record') {
      setCfStep('domain')
      return
    }
    setView('picker')
  }

  const handleCloudflareContinue = () => {
    if (cfStep === 'domain') {
      if (!selectedDomainId) {
        notify.error('Select a Cloudflare-linked domain.')
        return
      }
      setCfStep('record')
      return
    }

    if (!form.content.trim()) {
      notify.error('Record content is required.')
      return
    }
    createMutation.mutate()
  }

  if (view === 'manual') {
    return (
      <AddModal
        section={dnsSection}
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          handleOpenChange(nextOpen)
        }}
        nested
        initialValues={{ server_id: serverId }}
        onCreated={() => {
          onCreated()
          onOpenChange(false)
        }}
      />
    )
  }

  if (view === 'cloudflare') {
    const steps =
      cfStep === 'domain'
        ? [
            { id: 'domain', label: 'Domain' },
            { id: 'record', label: 'Record' },
          ]
        : [
            { id: 'domain', label: 'Domain' },
            { id: 'record', label: 'Record' },
          ]
    const activeIndex = cfStep === 'domain' ? 0 : 1

    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="flex max-h-[min(90vh,42em)] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[32em] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]">
          <DialogHeader className="space-y-3 border-b border-border/60 px-5 py-4 pr-12">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                onClick={handleCloudflareBack}
                disabled={createMutation.isPending}
                aria-label="Back"
              >
                <IconChevronLeft className="size-4" />
              </Button>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#f38020]/12 text-[#f38020]">
                  <IconBrandCloudflare className="size-4" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-[15px]">
                    {cfStep === 'domain'
                      ? 'Choose Cloudflare domain'
                      : 'Configure DNS record'}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {cfStep === 'domain'
                      ? 'Pick a domain already linked to Cloudflare in SelfOS.'
                      : 'Create the record on Cloudflare and link it to this server.'}
                  </DialogDescription>
                </div>
              </div>
            </div>
            <StepIndicator steps={steps} activeIndex={activeIndex} />
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {cfStep === 'domain' ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="server-dns-domain-search">Search domains</Label>
                  <Input
                    id="server-dns-domain-search"
                    value={domainSearch}
                    onChange={(event) => setDomainSearch(event.target.value)}
                    placeholder="Filter by domain or account…"
                  />
                </div>

                {domainsLoading ? (
                  <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                    <IconLoader2 className="mr-2 size-4 animate-spin" />
                    Loading domains…
                  </div>
                ) : filteredDomains.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                    {domains.length === 0
                      ? 'No Cloudflare-linked domains yet. Add a domain with Cloudflare account and zone ID first.'
                      : 'No domains match your search.'}
                  </p>
                ) : (
                  <ScrollArea className="max-h-[18em] pr-2">
                    <div className="grid gap-2">
                      {filteredDomains.map((domain) => (
                        <DomainOption
                          key={domain.id}
                          domain={domain}
                          selected={selectedDomainId === domain.id}
                          onSelect={() => setSelectedDomainId(domain.id)}
                        />
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </div>
            ) : selectedDomain ? (
              <DnsRecordForm
                zoneName={selectedDomain.name}
                form={form}
                onChange={setForm}
              />
            ) : null}
          </div>

          <DialogFooter className="border-t px-5 py-4">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCloudflareBack}
              disabled={createMutation.isPending}
            >
              Back
            </Button>
            <Button
              type="button"
              className="bg-[#f38020] text-white hover:bg-[#f38020]/90"
              onClick={handleCloudflareContinue}
              disabled={
                createMutation.isPending ||
                (cfStep === 'domain' && !selectedDomainId) ||
                (cfStep === 'record' && !form.content.trim())
              }
            >
              {createMutation.isPending
                ? 'Creating…'
                : cfStep === 'domain'
                  ? 'Continue'
                  : 'Create record'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[26em] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]">
        <DialogHeader className="space-y-1 border-b border-border/60 px-6 py-4 pr-12">
          <DialogTitle className="text-[15px] font-semibold tracking-tight">
            Add DNS record
          </DialogTitle>
          <DialogDescription className="text-xs">
            Point a Cloudflare domain at this server or add a manual record.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 px-6 py-5 sm:grid-cols-2">
          <AddOptionCard
            label="Cloudflare"
            description="Pick a linked domain and publish the record automatically."
            icon={IconBrandCloudflare}
            accentClass="group-hover:text-[#f38020]/20"
            onSelect={startCloudflare}
          />
          <AddOptionCard
            label="Manual"
            description="Create a DNS record in SelfOS without Cloudflare."
            icon={IconPencil}
            onSelect={() => setView('manual')}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}