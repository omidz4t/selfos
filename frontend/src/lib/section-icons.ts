import {
  IconActivity,
  IconApps,
  IconArrowsExchange,
  IconBrandCloudflare,
  IconCashBanknote,
  IconCloud,
  IconDatabase,
  IconFolder,
  IconGlobe,
  IconPig,
  IconHistory,
  IconKey,
  IconLink,
  IconLock,
  IconNetwork,
  IconReceipt,
  IconRepeat,
  IconServer,
  IconSettings,
  IconTag,
  IconUser,
  IconUsers,
  IconWallet,
  IconWorld,
  type Icon,
} from '@tabler/icons-react'

import { sections } from '@/sections'

export const sectionIcons: Record<string, Icon> = {
  providers: IconCloud,
  'provider-accounts': IconKey,
  'cloudflare-accounts': IconBrandCloudflare,
  'porkbun-accounts': IconPig,
  'linode-accounts': IconServer,
  'hetzner-accounts': IconServer,
  'ovh-accounts': IconServer,
  'azure-accounts': IconServer,
  projects: IconFolder,
  people: IconUsers,
  'person-keys': IconKey,
  'person-key-access': IconKey,
  websites: IconWorld,
  'website-accounts': IconUser,
  domains: IconGlobe,
  'dns-records': IconNetwork,
  'domain-activities': IconActivity,
  servers: IconServer,
  'server-access': IconLock,
  'server-services': IconApps,
  'server-service-accounts': IconUser,
  'server-systemd-units': IconSettings,
  'server-activities': IconHistory,
  'domain-invoices': IconReceipt,
  'server-invoices': IconReceipt,
  'hetzner-invoices': IconReceipt,
  'hetzner-invoice-items': IconReceipt,
  subscriptions: IconRepeat,
  'subscription-invoices': IconReceipt,
  /** People you pay — banknote, not generic receipt/DB. */
  payouts: IconCashBanknote,
  wallets: IconWallet,
  'wallet-transactions': IconArrowsExchange,
  blobs: IconDatabase,
  'blob-references': IconLink,
  'exchange-rates': IconArrowsExchange,
  'server-projects': IconLink,
  'project-people': IconUsers,
  'project-domains': IconGlobe,
  'project-dns-records': IconNetwork,
  tags: IconTag,
  'tag-assignments': IconLink,
}

/** Optional card accent (border/gradient/watermark) for group tiles e.g. /groups/finance. */
export type SectionCardAccent = {
  hoverBorderClass: string
  hoverGradientClass: string
  watermarkIconClass: string
}

export const sectionCardAccents: Record<string, SectionCardAccent> = {
  // Only Payouts on /groups/finance — teal banknote, distinct from other finance tiles.
  payouts: {
    hoverBorderClass: 'hover:border-teal-500/40',
    hoverGradientClass: 'group-hover:to-teal-500/[0.10]',
    watermarkIconClass:
      'text-teal-600/18 transition-opacity group-hover:text-teal-600/28 dark:text-teal-400/22 dark:group-hover:text-teal-400/32',
  },
}

export function accentForSectionId(
  sectionId: string,
): SectionCardAccent | undefined {
  return sectionCardAccents[sectionId]
}

export function iconForSectionId(sectionId: string): Icon {
  return sectionIcons[sectionId] ?? IconDatabase
}

export function iconForTaggableType(taggableType: string): Icon {
  const section = sections.find((entry) => entry.taggableType === taggableType)
  if (section) {
    return iconForSectionId(section.id)
  }
  return IconDatabase
}

export function taggableTypeSortKey(taggableType: string): number {
  const section = sections.find((entry) => entry.taggableType === taggableType)
  if (!section) {
    return 9_999
  }

  const groupOrder = [
    'Core',
    'People',
    'Websites',
    'Domains',
    'Servers',
    'Finance',
    'Relations',
    'Meta',
  ]
  const groupIndex = groupOrder.indexOf(section.group)
  const sectionIndex = sections.findIndex((entry) => entry.id === section.id)
  return (groupIndex < 0 ? 99 : groupIndex) * 100 + sectionIndex
}