import * as React from 'react'

import type { LiveDnsRecord } from '@/lib/cloudflare-dns-api'
import {
  DNS_RECORD_TYPES,
  DNS_TTL_OPTIONS,
  emptyRecordFormState,
  recordFormFromLive,
  recordFormToInput,
  supportsPriority,
  supportsProxied,
  type DnsRecordFormState,
} from '@/lib/dns-record-form'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'

type DnsManagerRecordDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  zoneName: string
  mode: 'create' | 'edit'
  record?: LiveDnsRecord
  saving?: boolean
  onSubmit: (input: ReturnType<typeof recordFormToInput>) => void
}

export function DnsManagerRecordDialog({
  open,
  onOpenChange,
  zoneName,
  mode,
  record,
  saving = false,
  onSubmit,
}: DnsManagerRecordDialogProps) {
  const [form, setForm] = React.useState<DnsRecordFormState>(
    emptyRecordFormState(),
  )

  React.useEffect(() => {
    if (!open) {
      return
    }
    if (mode === 'edit' && record) {
      setForm(recordFormFromLive(record))
      return
    }
    setForm(emptyRecordFormState())
  }, [open, mode, record])

  const proxiedSupported = supportsProxied(form.record_type)
  const prioritySupported = supportsPriority(form.record_type)

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    onSubmit(recordFormToInput(form))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 pt-5 pb-4">
            <DialogTitle className="text-[15px] font-semibold tracking-tight">
              {mode === 'create' ? 'Add DNS record' : 'Edit DNS record'}
            </DialogTitle>
            <p className="text-xs text-muted-foreground">
              Zone <span className="font-medium text-foreground">{zoneName}</span>
            </p>

            <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="dns-record-type">Type</Label>
                <Select
                  value={form.record_type}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      record_type: value,
                      proxied:
                        supportsProxied(value) ? current.proxied : false,
                    }))
                  }
                >
                  <SelectTrigger id="dns-record-type" className="w-full">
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
                <Label htmlFor="dns-record-host">Name</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="dns-record-host"
                    value={form.host}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        host: event.target.value,
                      }))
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
              <Label htmlFor="dns-record-content">
                {form.record_type === 'MX' ? 'Mail server' : 'Content'}
              </Label>
              <Input
                id="dns-record-content"
                value={form.content}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    content: event.target.value,
                  }))
                }
                placeholder={
                  form.record_type === 'A'
                    ? '192.0.2.1'
                    : form.record_type === 'AAAA'
                      ? '2001:db8::1'
                      : form.record_type === 'CNAME'
                        ? 'target.example.com'
                        : 'Value'
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {prioritySupported ? (
                <div className="space-y-1.5">
                  <Label htmlFor="dns-record-priority">Priority</Label>
                  <Input
                    id="dns-record-priority"
                    type="number"
                    min={0}
                    value={form.priority}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        priority: event.target.value,
                      }))
                    }
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="dns-record-ttl">TTL</Label>
                <Select
                  value={String(form.ttl)}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      ttl: Number.parseInt(value, 10),
                    }))
                  }
                >
                  <SelectTrigger id="dns-record-ttl" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DNS_TTL_OPTIONS.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={String(option.value)}
                      >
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
                    setForm((current) => ({
                      ...current,
                      proxied: checked === true,
                    }))
                  }
                />
                <span className="flex items-center gap-1.5">
                  <CloudflareBrandIcon size="md" />
                  Proxy through Cloudflare
                </span>
              </label>
            ) : null}
          </div>

          <DialogFooter className="border-t px-5 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !form.content.trim()}>
              {saving
                ? 'Saving…'
                : mode === 'create'
                  ? 'Save'
                  : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}