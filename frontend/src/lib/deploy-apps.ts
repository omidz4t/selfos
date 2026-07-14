import { IconMail, IconMailForward, IconVideo, type Icon } from '@tabler/icons-react'

import type { DeployAppId } from '@/lib/deployment-api'

export type DeployAppOption = {
  id: DeployAppId
  label: string
  description: string
  icon: Icon
  accentClass: string
  color: string
  defaultLabel: string
  defaultDnsHost: string
}

export const deployApps: DeployAppOption[] = [
  {
    id: 'madmail',
    label: 'Madmail',
    description: 'Chatmail server for Delta Chat — native binary install.',
    icon: IconMail,
    accentClass: 'group-hover:text-violet-500/20',
    color: '#7c3aed',
    defaultLabel: 'madmail',
    defaultDnsHost: 'mail',
  },
  {
    id: 'bedrud',
    label: 'Bedrud',
    description: 'Self-hosted video meetings — native binary, no Docker.',
    icon: IconVideo,
    accentClass: 'group-hover:text-blue-500/20',
    color: '#2563eb',
    defaultLabel: 'bedrud',
    defaultDnsHost: 'meet',
  },
  {
    id: 'relay',
    label: 'Chatmail Relay',
    description:
      'Official chatmail relay — cmdeploy on Debian 12 with Postfix, Dovecot, and Nginx.',
    icon: IconMailForward,
    accentClass: 'group-hover:text-emerald-500/20',
    color: '#059669',
    defaultLabel: 'relay',
    defaultDnsHost: 'chat',
  },
]

export function isDeployAppId(value: string): value is DeployAppId {
  return value === 'madmail' || value === 'bedrud' || value === 'relay'
}

export function findDeployApp(appId: string): DeployAppOption | undefined {
  const normalized = appId.trim().toLowerCase()
  return deployApps.find((app) => app.id === normalized)
}