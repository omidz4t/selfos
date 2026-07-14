const PROPERTY_FIELD_LABELS: Record<string, string> = {
  owner_person_id: 'Owner',
  purchased_for_person_id: 'Purchased for',
  purchased_from_website_id: 'Purchased from',
  managed_by_website_id: 'Managed by',
  provider_id: 'Provider',
  provider_account_id: 'Provider account',
  person_id: 'Person',
  website_id: 'Website',
  domain_id: 'Domain',
  server_id: 'Server',
  project_id: 'Project',
  key_id: 'Key',
  default_key_id: 'Default key',
  server_service_id: 'Service',
  cloudflare_account_id: 'Cloudflare account',
  account_balance_cents: 'Balance (cents)',
  account_balance_display: 'Account balance',
  balance_synced_at: 'Balance synced',
  registrar_provider_account_id: 'Registrar account',
  tag_id: 'Tag',
  taggable_id: 'Record',
  cancel_reminder_date: 'Cancel reminder',
}

export function propertyFieldLabel(field: string): string {
  const mapped = PROPERTY_FIELD_LABELS[field]
  if (mapped) {
    return mapped
  }

  if (field.endsWith('_id')) {
    return field
      .slice(0, -3)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase())
  }

  return field.replace(/_/g, ' ')
}