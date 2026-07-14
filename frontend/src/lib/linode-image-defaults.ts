import type { LinodeImage } from '@/lib/linode-create-api'

function isDebian13(image: LinodeImage): boolean {
  return (
    image.id.includes('debian13') ||
    image.label.toLowerCase().includes('debian 13')
  )
}

function isDebian12(image: LinodeImage): boolean {
  return (
    image.id.includes('debian12') ||
    image.label.toLowerCase().includes('debian 12')
  )
}

function isDebian(image: LinodeImage): boolean {
  const haystack = `${image.id} ${image.label}`.toLowerCase()
  return haystack.includes('debian')
}

/** Chatmail relay requires Debian 12 — see chatmail.at/doc/relay/getting_started.html */
export function pickPreferredRelayDebianImage(
  images: LinodeImage[],
): LinodeImage | undefined {
  const active = images.filter((image) => !image.deprecated)
  return (
    active.find(isDebian12) ??
    active.find(isDebian) ??
    active[0]
  )
}

export function pickPreferredDebianImage(
  images: LinodeImage[],
): LinodeImage | undefined {
  const active = images.filter((image) => !image.deprecated)
  return (
    active.find(isDebian13) ??
    active.find(isDebian12) ??
    active.find(isDebian) ??
    active[0]
  )
}

export function pickPreferredLinodeImage(
  images: LinodeImage[],
): LinodeImage | undefined {
  return pickPreferredDebianImage(images)
}