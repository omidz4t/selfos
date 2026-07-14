import type { DeployAppId, DeployedService } from '@/lib/deployment-api'

function normalizeForCompare(label: string): string {
  return label.trim().toLowerCase()
}

function collectServerNames(servers: Record<string, unknown>[]): string[] {
  const labels = new Set<string>()
  for (const server of servers) {
    const name = String(server.name ?? '').trim()
    if (name) {
      labels.add(name)
    }
  }
  return [...labels]
}

export function collectLinodeInstanceLabels(
  servers: Record<string, unknown>[],
): string[] {
  return collectServerNames(servers)
}

export function collectHetznerServerNames(
  servers: Record<string, unknown>[],
): string[] {
  return collectServerNames(servers)
}

export function isLinodeLabelTaken(
  label: string,
  takenLabels: Iterable<string>,
): boolean {
  const normalized = normalizeForCompare(label)
  if (!normalized) {
    return false
  }
  for (const taken of takenLabels) {
    if (normalizeForCompare(taken) === normalized) {
      return true
    }
  }
  return false
}

export function suggestUniqueDeployLabel(
  baseLabel: string,
  takenLabels: Iterable<string>,
): string {
  const base = baseLabel.trim() || 'server'
  if (!isLinodeLabelTaken(base, takenLabels)) {
    return base
  }

  for (let index = 2; index <= 99; index += 1) {
    const candidate = `${base}-${index}`
    if (!isLinodeLabelTaken(candidate, takenLabels)) {
      return candidate
    }
  }

  return `${base}-${Date.now().toString(36).slice(-4)}`
}

export function suggestDeployLabelFromHost(
  baseLabel: string,
  dnsHost: string,
  takenLabels: Iterable<string>,
): string {
  const host = dnsHost.trim()
  if (host && host !== '@') {
    const candidate = `${baseLabel.trim()}-${host}`
    if (!isLinodeLabelTaken(candidate, takenLabels)) {
      return candidate
    }
  }
  return suggestUniqueDeployLabel(baseLabel, takenLabels)
}

export function deployedAppServerLabels(
  services: DeployedService[],
  appId: DeployAppId,
): string[] {
  const labels = new Set<string>()
  for (const service of services) {
    if (service.summary.app !== appId) {
      continue
    }
    const label = service.summary.server_label.trim()
    if (label) {
      labels.add(label)
    }
  }
  return [...labels]
}

export function formatTakenLabelsHint(
  labels: string[],
  provider: 'Linode' | 'Hetzner' = 'Linode',
): string | null {
  if (labels.length === 0) {
    return null
  }
  const preview = labels.slice(0, 6).join(', ')
  const suffix = labels.length > 6 ? `, +${labels.length - 6} more` : ''
  return `Already in use on this ${provider} account: ${preview}${suffix}`
}