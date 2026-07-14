import * as React from 'react'
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  defaultRelayDeployConfig,
  relayHasAdvancedConfig,
  RELAY_INI_DEFAULTS,
  relayEffectiveMailDomain,
  type RelayDeployConfig,
} from '@/lib/relay-deploy-config'
import { cn } from '@/lib/utils'

type RelayDeployConfigFormProps = {
  config: RelayDeployConfig
  onChange: (config: RelayDeployConfig) => void
  useDomain: boolean
  appDomain: string
  accentColor?: string
  idPrefix?: string
  /** Full deploy page shows all chatmail.ini groups; wizard stays compact */
  variant?: 'section' | 'embedded'
}

function ConfigGroup({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('space-y-3 rounded-lg border bg-muted/10 p-4', className)}>
      <div className="space-y-1">
        <p className="text-sm font-semibold tracking-tight">{title}</p>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  )
}

function ToggleRow({
  label,
  description,
  active,
  accentColor,
  onToggle,
  compact,
  disabled,
}: {
  label: string
  description: string
  active: boolean
  accentColor?: string
  onToggle: () => void
  compact?: boolean
  disabled?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between rounded-lg border px-3 py-2.5',
        compact && 'border-0 bg-transparent px-0 py-0',
        disabled && 'opacity-60',
      )}
    >
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant={active ? 'default' : 'outline'}
        onClick={onToggle}
        disabled={disabled}
        style={active && accentColor ? { backgroundColor: accentColor } : undefined}
        className={active ? 'hover:opacity-90' : undefined}
      >
        {active ? 'Yes' : 'No'}
      </Button>
    </div>
  )
}

function OptionalNumberField({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string
  label: string
  value: string
  placeholder: string
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={`Default: ${placeholder}`}
      />
    </div>
  )
}

function AdvancedSection({
  open,
  onOpenChange,
  customized,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customized: boolean
  children: React.ReactNode
}) {
  return (
    <div className="rounded-lg border bg-muted/10">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        {open ? (
          <IconChevronDown className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-tight">Advanced</p>
          <p className="text-xs text-muted-foreground">
            Privacy details, rate limits, retention, metrics, and debugging.
          </p>
        </div>
        {customized && !open ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            Customized
          </span>
        ) : null}
      </button>
      {open ? <div className="space-y-4 border-t px-4 pb-4 pt-3">{children}</div> : null}
    </div>
  )
}

export function RelayDeployConfigForm({
  config,
  onChange,
  useDomain,
  appDomain,
  accentColor,
  idPrefix = 'relay-config',
  variant = 'section',
}: RelayDeployConfigFormProps) {
  const embedded = variant === 'embedded'
  const [advancedOpen, setAdvancedOpen] = React.useState(() =>
    relayHasAdvancedConfig(config),
  )

  const patch = (partial: Partial<RelayDeployConfig>) => {
    onChange({ ...config, ...partial })
  }

  const effectiveDomain =
    useDomain && appDomain.trim()
      ? relayEffectiveMailDomain(appDomain, config.self_signed_tls)
      : null

  const tlsFields = (
    <>
      {useDomain ? (
        <ToggleRow
          label="Self-signed TLS"
          description="Underscore-prefixed mail domain for private or test relays."
          active={config.self_signed_tls}
          accentColor={accentColor}
          onToggle={() => patch({ self_signed_tls: !config.self_signed_tls })}
          compact={embedded}
        />
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          IP-only relays use self-signed TLS automatically.
        </p>
      )}

      {effectiveDomain ? (
        <p className="text-xs text-muted-foreground">
          cmdeploy mail domain:{' '}
          <span className="font-mono text-foreground">{effectiveDomain}</span>
        </p>
      ) : null}

      <ToggleRow
        label="Disable IPv6"
        description="Skip IPv6 when the server has no public IPv6."
        active={config.disable_ipv6}
        accentColor={accentColor}
        onToggle={() => patch({ disable_ipv6: !config.disable_ipv6 })}
        compact={embedded}
      />

      <div className={cn('grid gap-4 sm:grid-cols-2', embedded && 'gap-3')}>
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-www-folder`}>Web pages</Label>
          <Select
            value={config.www_folder}
            onValueChange={(value: RelayDeployConfig['www_folder']) =>
              patch({ www_folder: value })
            }
          >
            <SelectTrigger id={`${idPrefix}-www-folder`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={embedded ? 'z-[250]' : undefined}>
              <SelectItem value="default">
                Default (index, info, policy + QR)
              </SelectItem>
              <SelectItem value="disabled">Disabled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-iroh-relay`}>Iroh relay URL</Label>
          <Input
            id={`${idPrefix}-iroh-relay`}
            value={config.iroh_relay}
            onChange={(event) => patch({ iroh_relay: event.target.value })}
            placeholder="Leave empty for built-in relay on this domain"
          />
        </div>
      </div>
    </>
  )

  const privacyFields = (
    <div className={cn('grid gap-4 sm:grid-cols-2', embedded && 'gap-3')}>
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-privacy-mail`}>Privacy contact email</Label>
        <Input
          id={`${idPrefix}-privacy-mail`}
          type="email"
          value={config.privacy_mail}
          onChange={(event) => patch({ privacy_mail: event.target.value })}
          placeholder="privacy@example.org"
        />
      </div>

      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-privacy-postal`}>Privacy postal address</Label>
        <Textarea
          id={`${idPrefix}-privacy-postal`}
          value={config.privacy_postal}
          onChange={(event) => patch({ privacy_postal: event.target.value })}
          placeholder="Organization name and postal address for policy.html"
          rows={embedded ? 2 : 3}
        />
      </div>
    </div>
  )

  const advancedFields = (
    <>
      <ConfigGroup
        title="Privacy policy"
        description="Contact details embedded in the generated policy.html page."
        className="border-0 bg-transparent p-0"
      >
        {privacyFields}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor={`${idPrefix}-privacy-pdo`}>
              Privacy data officer (postal)
            </Label>
            <Textarea
              id={`${idPrefix}-privacy-pdo`}
              value={config.privacy_pdo}
              onChange={(event) => patch({ privacy_pdo: event.target.value })}
              rows={2}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor={`${idPrefix}-privacy-supervisor`}>
              Privacy supervisor (postal)
            </Label>
            <Textarea
              id={`${idPrefix}-privacy-supervisor`}
              value={config.privacy_supervisor}
              onChange={(event) =>
                patch({ privacy_supervisor: event.target.value })
              }
              rows={2}
            />
          </div>
        </div>
      </ConfigGroup>

      <ConfigGroup
        title="Address limits"
        description="Rate limits and mailbox constraints. Leave blank to keep chatmail defaults."
        className="border-0 bg-transparent p-0"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <OptionalNumberField
            id={`${idPrefix}-send-rate`}
            label="Max sends / user / minute"
            value={config.max_user_send_per_minute}
            placeholder={RELAY_INI_DEFAULTS.max_user_send_per_minute}
            onChange={(value) => patch({ max_user_send_per_minute: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-send-burst`}
            label="Send burst size"
            value={config.max_user_send_burst_size}
            placeholder={RELAY_INI_DEFAULTS.max_user_send_burst_size}
            onChange={(value) => patch({ max_user_send_burst_size: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-mailbox-size`}
            label="Max mailbox size"
            value={config.max_mailbox_size}
            placeholder={RELAY_INI_DEFAULTS.max_mailbox_size}
            onChange={(value) => patch({ max_mailbox_size: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-message-size`}
            label="Max message size (bytes)"
            value={config.max_message_size}
            placeholder={RELAY_INI_DEFAULTS.max_message_size}
            onChange={(value) => patch({ max_message_size: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-username-min`}
            label="Min username length"
            value={config.username_min_length}
            placeholder={RELAY_INI_DEFAULTS.username_min_length}
            onChange={(value) => patch({ username_min_length: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-username-max`}
            label="Max username length"
            value={config.username_max_length}
            placeholder={RELAY_INI_DEFAULTS.username_max_length}
            onChange={(value) => patch({ username_max_length: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-password-min`}
            label="Min password length"
            value={config.password_min_length}
            placeholder={RELAY_INI_DEFAULTS.password_min_length}
            onChange={(value) => patch({ password_min_length: value })}
          />
        </div>
      </ConfigGroup>

      <ConfigGroup
        title="Mail retention"
        description="Automatic deletion policies in days."
        className="border-0 bg-transparent p-0"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <OptionalNumberField
            id={`${idPrefix}-delete-mails`}
            label="Delete all mail after (days)"
            value={config.delete_mails_after}
            placeholder={RELAY_INI_DEFAULTS.delete_mails_after}
            onChange={(value) => patch({ delete_mails_after: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-delete-large`}
            label="Delete large mail after (days)"
            value={config.delete_large_after}
            placeholder={RELAY_INI_DEFAULTS.delete_large_after}
            onChange={(value) => patch({ delete_large_after: value })}
          />
          <OptionalNumberField
            id={`${idPrefix}-delete-inactive`}
            label="Delete inactive users after (days)"
            value={config.delete_inactive_users_after}
            placeholder={RELAY_INI_DEFAULTS.delete_inactive_users_after}
            onChange={(value) => patch({ delete_inactive_users_after: value })}
          />
        </div>
      </ConfigGroup>

      <ConfigGroup
        title="Observability"
        description="mtail OpenMetrics endpoint for Prometheus/Grafana (bind to a private address only)."
        className="border-0 bg-transparent p-0"
      >
        <div className="grid gap-1.5 sm:max-w-sm">
          <Label htmlFor={`${idPrefix}-mtail`}>mtail listen address</Label>
          <Input
            id={`${idPrefix}-mtail`}
            value={config.mtail_address}
            onChange={(event) => patch({ mtail_address: event.target.value })}
            placeholder={`Default: ${RELAY_INI_DEFAULTS.mtail_address}`}
            className="font-mono text-xs"
          />
        </div>
      </ConfigGroup>

      <ConfigGroup
        title="Debugging"
        description="Not recommended for production — increases disk or memory use."
        className="border-0 bg-transparent p-0"
      >
        <div className="space-y-3">
          <ToggleRow
            label="IMAP raw protocol log"
            description='Writes per-maildir ".in/.out" trace files on the server.'
            active={config.imap_rawlog}
            accentColor={accentColor}
            onToggle={() => patch({ imap_rawlog: !config.imap_rawlog })}
          />
          <ToggleRow
            label="IMAP COMPRESS extension"
            description="Higher memory use; prevents IMAP process hibernation."
            active={config.imap_compress}
            accentColor={accentColor}
            onToggle={() => patch({ imap_compress: !config.imap_compress })}
          />
        </div>
      </ConfigGroup>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-xs text-muted-foreground"
          onClick={() => onChange(defaultRelayDeployConfig())}
        >
          Reset relay config to defaults
        </Button>
      </div>
    </>
  )

  if (embedded) {
    return (
      <div className="space-y-3">
        {tlsFields}
        {privacyFields}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <ConfigGroup
        title="TLS & networking"
        description="Certificate mode and network options written to chatmail.ini before cmdeploy run."
      >
        {tlsFields}
      </ConfigGroup>

      <AdvancedSection
        open={advancedOpen}
        onOpenChange={setAdvancedOpen}
        customized={relayHasAdvancedConfig(config)}
      >
        {advancedFields}
      </AdvancedSection>
    </div>
  )
}