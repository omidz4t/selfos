import * as React from 'react'
import {
  IconBrandDebian,
  IconBrandRedhat,
  IconBrandUbuntu,
  IconBrandWindows,
  IconServer,
  type Icon,
} from '@tabler/icons-react'

import { cn } from '@/lib/utils'

export type OsBrand = {
  icon: Icon
  color?: string
}

type OsBrandKind =
  | { kind: 'tabler'; icon: Icon; color?: string }
  | { kind: 'simple'; slug: string; color?: string }
  | { kind: 'fallback' }

const SIMPLE_ICON_BRANDS: Array<{
  match: (value: string) => boolean
  slug: string
  color?: string
}> = [
  { match: (v) => v.includes('kali'), slug: 'kalilinux', color: '557CFF' },
  { match: (v) => v.includes('arch'), slug: 'archlinux', color: '1793D1' },
  { match: (v) => v.includes('alpine'), slug: 'alpinelinux', color: '0D597F' },
  { match: (v) => v.includes('fedora'), slug: 'fedora', color: '294172' },
  { match: (v) => v.includes('centos'), slug: 'centos', color: '262577' },
  { match: (v) => v.includes('alma'), slug: 'almalinux', color: '0F4266' },
  { match: (v) => v.includes('rocky'), slug: 'rockylinux', color: '10B981' },
  {
    match: (v) => v.includes('opensuse') || v.includes('suse'),
    slug: 'opensuse',
    color: '73BA25',
  },
  { match: (v) => v.includes('gentoo'), slug: 'gentoo', color: '54487A' },
  { match: (v) => v.includes('slackware'), slug: 'slackware', color: '000000' },
  { match: (v) => v.includes('flatcar'), slug: 'flatcar', color: '262627' },
  { match: (v) => v.includes('docker'), slug: 'docker', color: '2496ED' },
]

function tablerBrandForName(normalized: string): OsBrandKind | null {
  if (normalized.includes('ubuntu')) {
    return { kind: 'tabler', icon: IconBrandUbuntu, color: '#E95420' }
  }

  if (normalized.includes('debian')) {
    return { kind: 'tabler', icon: IconBrandDebian, color: '#A80030' }
  }

  if (normalized.includes('windows')) {
    return { kind: 'tabler', icon: IconBrandWindows, color: '#0078D4' }
  }

  if (
    normalized.includes('redhat') ||
    normalized.includes('red hat') ||
    normalized.includes('rhel')
  ) {
    return { kind: 'tabler', icon: IconBrandRedhat, color: '#EE0000' }
  }

  return null
}

function simpleBrandForName(normalized: string): OsBrandKind | null {
  for (const brand of SIMPLE_ICON_BRANDS) {
    if (brand.match(normalized)) {
      return { kind: 'simple', slug: brand.slug, color: brand.color }
    }
  }
  return null
}

export function distroKeyFromLinodeImageId(imageId: string): string {
  const slug = imageId.replace(/^linode\//, '').toLowerCase()
  return slug.replace(/[\d].*$/, '').replace(/[._-]+$/, '')
}

function resolveOsBrand(...candidates: string[]): OsBrandKind {
  for (const candidate of candidates) {
    const normalized = candidate.trim().toLowerCase()
    if (!normalized) {
      continue
    }

    const tabler = tablerBrandForName(normalized)
    if (tabler) {
      return tabler
    }

    const simple = simpleBrandForName(normalized)
    if (simple) {
      return simple
    }
  }

  return { kind: 'fallback' }
}

export function osBrandForName(osName: string): OsBrand | null {
  const brand = resolveOsBrand(osName)
  if (brand.kind !== 'tabler') {
    return null
  }

  return { icon: brand.icon, color: brand.color }
}

export function osBrandForLinodeImage(image: {
  id: string
  label: string
  vendor?: string | null
}): OsBrandKind {
  return resolveOsBrand(
    image.label,
    image.vendor ?? '',
    distroKeyFromLinodeImageId(image.id),
    image.id.replace(/^linode\//, ''),
  )
}

function SimpleIconBrand({
  slug,
  color,
  className,
}: {
  slug: string
  color?: string
  className?: string
}) {
  const [failed, setFailed] = React.useState(false)

  if (failed) {
    return <IconServer className={className} stroke={1.75} />
  }

  const colorSuffix = color ? `/${color.replace('#', '')}` : ''

  return (
    <img
      src={`https://cdn.simpleicons.org/${slug}${colorSuffix}`}
      alt=""
      className={cn(className, 'object-contain')}
      onError={() => setFailed(true)}
    />
  )
}

export function OsBrandIcon({
  osName,
  linodeImageId,
  vendor,
  className = 'size-4 shrink-0',
}: {
  osName: string
  linodeImageId?: string
  vendor?: string | null
  className?: string
}) {
  const brand = linodeImageId
    ? resolveOsBrand(
        osName,
        vendor ?? '',
        distroKeyFromLinodeImageId(linodeImageId),
        linodeImageId.replace(/^linode\//, ''),
      )
    : resolveOsBrand(osName)

  if (brand.kind === 'simple') {
    return (
      <SimpleIconBrand slug={brand.slug} color={brand.color} className={className} />
    )
  }

  if (brand.kind === 'tabler') {
    const Icon = brand.icon
    return (
      <Icon
        className={className}
        style={brand.color ? { color: brand.color } : undefined}
      />
    )
  }

  return <IconServer className={className} stroke={1.75} />
}