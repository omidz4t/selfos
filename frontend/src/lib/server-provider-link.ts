import type { ForwardRelation } from '@/hooks/use-entity-detail'

export type ServerProviderKind = 'linode' | 'hetzner' | 'ovh' | 'arvan' | 'azure'

export type ServerProviderBinding = {
  kind: ServerProviderKind
  field: string
  sectionId: string
  recordId: string
  record: Record<string, unknown>
  labelFields: string[]
}

const PROVIDER_BINDINGS: Array<
  Omit<ServerProviderBinding, 'recordId' | 'record'> & { field: string }
> = [
  {
    kind: 'linode',
    field: 'linode_account_id',
    sectionId: 'linode-accounts',
    labelFields: ['account_email'],
  },
  {
    kind: 'hetzner',
    field: 'hetzner_account_id',
    sectionId: 'hetzner-accounts',
    labelFields: ['account_email', 'account_name'],
  },
  {
    kind: 'ovh',
    field: 'ovh_account_id',
    sectionId: 'ovh-accounts',
    labelFields: ['account_email', 'account_name'],
  },
  {
    kind: 'arvan',
    field: 'arvan_account_id',
    sectionId: 'arvan-accounts',
    labelFields: ['account_email', 'account_name'],
  },
  {
    kind: 'azure',
    field: 'azure_account_id',
    sectionId: 'azure-accounts',
    labelFields: ['account_email', 'account_name', 'subscription_name'],
  },
]

export function forwardRelationsByField(
  forwardRelations: ForwardRelation[] | undefined,
): Map<string, ForwardRelation> {
  return new Map(
    (forwardRelations ?? []).map((relation) => [relation.field, relation]),
  )
}

export function resolveServerProviderBinding(
  forwardByField: Map<string, ForwardRelation>,
): ServerProviderBinding | null {
  for (const config of PROVIDER_BINDINGS) {
    const relation = forwardByField.get(config.field)
    if (!relation?.record) {
      continue
    }
    return {
      kind: config.kind,
      field: config.field,
      sectionId: config.sectionId,
      recordId: relation.recordId,
      record: relation.record,
      labelFields: config.labelFields,
    }
  }
  return null
}

export type ServerProviderConsoleLink = {
  url: string
  label: string
}

function ovhManagerOrigin(endpoint: string | null | undefined): string {
  const value = endpoint?.trim().toLowerCase()
  if (value === 'ovh-us') {
    return 'https://us.ovhcloud.com/manager'
  }
  if (value === 'ovh-ca') {
    return 'https://ca.ovh.com/manager'
  }
  return 'https://www.ovh.com/manager'
}

function ovhConsoleUrl(
  ovhServerId: string,
  endpoint?: string | null,
): string | null {
  const trimmed = ovhServerId.trim()
  if (!trimmed) {
    return null
  }
  const origin = ovhManagerOrigin(endpoint)
  if (trimmed.startsWith('vps:')) {
    const serviceName = trimmed.slice('vps:'.length).trim()
    return serviceName
      ? `${origin}/#/dedicated/vps/${encodeURIComponent(serviceName)}`
      : null
  }
  if (trimmed.startsWith('dedicated:')) {
    const serviceName = trimmed.slice('dedicated:'.length).trim()
    return serviceName
      ? `${origin}/#/dedicated/server/${encodeURIComponent(serviceName)}`
      : null
  }
  return null
}

export function serverProviderConsoleLink(
  server: Record<string, unknown>,
  account?: Record<string, unknown> | null,
): ServerProviderConsoleLink | null {
  const linodeInstanceId = String(server.linode_instance_id ?? '').trim()
  if (linodeInstanceId) {
    return {
      url: `https://cloud.linode.com/linodes/${encodeURIComponent(linodeInstanceId)}`,
      label: 'Linode Cloud Manager',
    }
  }

  const hetznerServerId = String(server.hetzner_server_id ?? '').trim()
  if (hetznerServerId) {
    return {
      url: 'https://console.hetzner.cloud/',
      label: 'Hetzner Cloud Console',
    }
  }

  const ovhServerId = String(server.ovh_server_id ?? '').trim()
  if (ovhServerId) {
    const url = ovhConsoleUrl(
      ovhServerId,
      typeof account?.endpoint === 'string' ? account.endpoint : null,
    )
    return url ? { url, label: 'OVH Manager' } : null
  }

  const arvanServerId = String(server.arvan_server_id ?? '').trim()
  if (arvanServerId) {
    return {
      url: 'https://panel.arvancloud.ir',
      label: 'Arvan Cloud Panel',
    }
  }

  const azureVmId = String(server.azure_vm_id ?? '').trim()
  if (azureVmId) {
    return {
      url: `https://portal.azure.com/#resource${azureVmId}`,
      label: 'Azure Portal',
    }
  }

  return null
}