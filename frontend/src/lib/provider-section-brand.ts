import type * as React from 'react'

import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import { PorkbunBrandIcon } from '@/lib/porkbun-brand'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { AzureBrandIcon, azureBrandColor } from '@/lib/azure-brand'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import { OvhBrandIcon, ovhBrandColor } from '@/lib/ovh-brand'

type BrandIconProps = {
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

export type ProviderSectionBrand = {
  color: string
  hoverBorderClass: string
  hoverGradientClass: string
  watermarkIconClass: string
  iconShellClass: string
  headerGradientClass: string
  accountLinkChipClass: string
  BrandIcon: React.ComponentType<BrandIconProps>
}

export const providerSectionBrands = {
  'cloudflare-accounts': {
    color: '#f38020',
    hoverBorderClass: 'hover:border-[#f38020]/35',
    hoverGradientClass: 'group-hover:to-[#f38020]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#f38020]/25 bg-[#f38020]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#f38020]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#f38020]/30 bg-[#f38020]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#f38020]/45 hover:bg-[#f38020]/15',
    BrandIcon: CloudflareBrandIcon,
  },
  'porkbun-accounts': {
    color: '#E91E8C',
    hoverBorderClass: 'hover:border-[#E91E8C]/35',
    hoverGradientClass: 'group-hover:to-[#E91E8C]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#E91E8C]/25 bg-[#E91E8C]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#E91E8C]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E91E8C]/30 bg-[#E91E8C]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#E91E8C]/45 hover:bg-[#E91E8C]/15',
    BrandIcon: PorkbunBrandIcon,
  },
  'linode-accounts': {
    color: linodeBrandColor,
    hoverBorderClass: 'hover:border-[#00b050]/35',
    hoverGradientClass: 'group-hover:to-[#00b050]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#00b050]/25 bg-[#00b050]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#00b050]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#00b050]/30 bg-[#00b050]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#00b050]/45 hover:bg-[#00b050]/15',
    BrandIcon: LinodeBrandIcon,
  },
  'hetzner-accounts': {
    color: hetznerBrandColor,
    hoverBorderClass: 'hover:border-[#d50c2d]/35',
    hoverGradientClass: 'group-hover:to-[#d50c2d]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#d50c2d]/25 bg-[#d50c2d]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#d50c2d]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#d50c2d]/30 bg-[#d50c2d]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#d50c2d]/45 hover:bg-[#d50c2d]/15',
    BrandIcon: HetznerBrandIcon,
  },
  'ovh-accounts': {
    color: ovhBrandColor,
    hoverBorderClass: 'hover:border-[#123F6D]/35',
    hoverGradientClass: 'group-hover:to-[#123F6D]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#123F6D]/25 bg-[#123F6D]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#123F6D]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#123F6D]/30 bg-[#123F6D]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#123F6D]/45 hover:bg-[#123F6D]/15',
    BrandIcon: OvhBrandIcon,
  },
  'arvan-accounts': {
    color: arvanBrandColor,
    hoverBorderClass: 'hover:border-[#00A3A3]/35',
    hoverGradientClass: 'group-hover:to-[#00A3A3]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#00A3A3]/25 bg-[#00A3A3]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#00A3A3]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#00A3A3]/30 bg-[#00A3A3]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#00A3A3]/45 hover:bg-[#00A3A3]/15',
    BrandIcon: ArvanBrandIcon,
  },
  'azure-accounts': {
    color: azureBrandColor,
    hoverBorderClass: 'hover:border-[#0078D4]/35',
    hoverGradientClass: 'group-hover:to-[#0078D4]/[0.06]',
    watermarkIconClass: 'opacity-[0.16] group-hover:opacity-[0.24]',
    iconShellClass: 'border border-[#0078D4]/25 bg-[#0078D4]/10',
    headerGradientClass:
      'bg-gradient-to-br from-[#0078D4]/14 via-muted/50 to-background',
    accountLinkChipClass:
      'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#0078D4]/30 bg-[#0078D4]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#0078D4]/45 hover:bg-[#0078D4]/15',
    BrandIcon: AzureBrandIcon,
  },
} as const satisfies Record<string, ProviderSectionBrand>

export type ProviderSectionId = keyof typeof providerSectionBrands

export function brandForProviderSection(
  sectionId: string,
): ProviderSectionBrand | undefined {
  if (sectionId in providerSectionBrands) {
    return providerSectionBrands[sectionId as ProviderSectionId]
  }
  return undefined
}

export function brandForProviderAccountSection(
  sectionId: string,
): ProviderSectionBrand | undefined {
  return brandForProviderSection(sectionId)
}