import {
  IconBrandCloudflare,
  IconCoin,
  IconDatabase,
  IconNetwork,
  IconServer,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react'

export type DashboardArea = {
  id: string
  label: string
  primarySectionId: string
  sectionIds: string[]
  icon: typeof IconDatabase
}

export const dashboardAreas: DashboardArea[] = [
  {
    id: 'providers',
    label: 'Providers',
    primarySectionId: 'providers',
    sectionIds: ['providers'],
    icon: IconDatabase,
  },
  {
    id: 'projects',
    label: 'Projects',
    primarySectionId: 'projects',
    sectionIds: ['projects'],
    icon: IconDatabase,
  },
  {
    id: 'people',
    label: 'People',
    primarySectionId: 'people',
    sectionIds: ['people'],
    icon: IconUsers,
  },
  {
    id: 'domains',
    label: 'Domains',
    primarySectionId: 'domains',
    sectionIds: ['domains'],
    icon: IconBrandCloudflare,
  },
  {
    id: 'websites',
    label: 'Websites',
    primarySectionId: 'websites',
    sectionIds: ['websites'],
    icon: IconWorld,
  },
  {
    id: 'dns',
    label: 'DNS',
    primarySectionId: 'dns-records',
    sectionIds: ['dns-records'],
    icon: IconNetwork,
  },
  {
    id: 'server',
    label: 'Server',
    primarySectionId: 'servers',
    sectionIds: ['servers'],
    icon: IconServer,
  },
  {
    id: 'invoices',
    label: 'Invoices',
    primarySectionId: 'domain-invoices',
    sectionIds: [
      'domain-invoices',
      'server-invoices',
      'subscriptions',
      'subscription-invoices',
      'payouts',
      'wallets',
      'wallet-transactions',
    ],
    icon: IconCoin,
  },
]