import type { HetznerImage } from '@/lib/hetzner-create-api'

function isUbuntu2404(image: HetznerImage): boolean {
  const haystack = `${image.name} ${image.description}`.toLowerCase()
  return haystack.includes('ubuntu') && haystack.includes('24.04')
}

function isUbuntu(image: HetznerImage): boolean {
  const haystack = `${image.name} ${image.os_flavor}`.toLowerCase()
  return haystack.includes('ubuntu')
}

export function pickPreferredHetznerImage(
  images: HetznerImage[],
): HetznerImage | undefined {
  if (images.length === 0) {
    return undefined
  }
  return images.find(isUbuntu2404) ?? images.find(isUbuntu) ?? images[0]
}