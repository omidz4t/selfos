import { isCloudflareDnsProvider } from '@/lib/cloudflare-brand'
import { propertyFieldLabel } from '@/lib/property-field-label'

export type DomainSetupGap = {
  field: string
  title: string
  message: string
  actionLabel: string
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === ''
}

function gap(
  field: string,
  title: string,
  message: string,
  actionLabel?: string,
): DomainSetupGap {
  return {
    field,
    title,
    message,
    actionLabel: actionLabel ?? `Add ${propertyFieldLabel(field).toLowerCase()}`,
  }
}

export function dnsCloudflareSetupGaps(
  record: Record<string, unknown>,
): DomainSetupGap[] {
  const gaps: DomainSetupGap[] = []
  const dnsProvider = String(record.dns_provider ?? '').trim()
  const usesCloudflare =
    isCloudflareDnsProvider(dnsProvider) || isEmpty(record.dns_provider)

  if (isEmpty(record.dns_provider)) {
    gaps.push(
      gap(
        'dns_provider',
        'DNS provider is missing',
        'Set where DNS for this domain is managed (for example Cloudflare).',
        'Add DNS provider',
      ),
    )
  }

  if (usesCloudflare && isEmpty(record.cloudflare_account_id)) {
    gaps.push(
      gap(
        'cloudflare_account_id',
        'Cloudflare account is missing',
        'Link the Cloudflare account that manages this domain.',
        'Link Cloudflare account',
      ),
    )
  }

  if (
    !isEmpty(record.cloudflare_account_id) &&
    isEmpty(record.cloudflare_zone_id)
  ) {
    gaps.push(
      gap(
        'cloudflare_zone_id',
        'Cloudflare zone ID is missing',
        'Add the zone ID so DNS Manager and sync can target the right zone.',
        'Add zone ID',
      ),
    )
  }

  return gaps
}

export function registrationSetupGaps(
  record: Record<string, unknown>,
): DomainSetupGap[] {
  const gaps: DomainSetupGap[] = []

  if (isEmpty(record.registrar)) {
    gaps.push(
      gap(
        'registrar',
        'Registrar is missing',
        'Add who you bought this domain from (for example Cloudflare Registrar or Namecheap).',
        'Add registrar',
      ),
    )
  }

  if (
    !isEmpty(record.registrar) &&
    isEmpty(record.registrar_provider_account_id)
  ) {
    gaps.push(
      gap(
        'registrar_provider_account_id',
        'Registrar account is missing',
        'Link the provider account used to purchase or renew this domain.',
        'Link registrar account',
      ),
    )
  }

  return gaps
}

export function ownershipSetupGaps(
  record: Record<string, unknown>,
): DomainSetupGap[] {
  const gaps: DomainSetupGap[] = []

  if (isEmpty(record.owner_person_id)) {
    gaps.push(
      gap(
        'owner_person_id',
        'Owner is missing',
        'Assign who owns this domain in SelfOS.',
        'Add owner',
      ),
    )
  }

  return gaps
}