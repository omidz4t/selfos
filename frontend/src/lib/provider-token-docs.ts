import cloudflareGlobalKeyDoc from '@/content/provider-tokens/cloudflare-global-key.md?raw'
import cloudflareTokenDoc from '@/content/provider-tokens/cloudflare-token.md?raw'
import hetznerDoc from '@/content/provider-tokens/hetzner.md?raw'
import linodeDoc from '@/content/provider-tokens/linode.md?raw'
import azureDoc from '@/content/provider-tokens/azure.md?raw'
import arvanDoc from '@/content/provider-tokens/arvan.md?raw'
import ovhDoc from '@/content/provider-tokens/ovh.md?raw'
import porkbunDoc from '@/content/provider-tokens/porkbun.md?raw'

export type ProviderTokenDocId =
  | 'hetzner'
  | 'linode'
  | 'cloudflare-token'
  | 'cloudflare-global-key'
  | 'ovh'
  | 'arvan'
  | 'azure'
  | 'porkbun'

const docs: Record<ProviderTokenDocId, { title: string; markdown: string }> = {
  hetzner: {
    title: 'Hetzner API token',
    markdown: hetznerDoc,
  },
  linode: {
    title: 'Linode API token',
    markdown: linodeDoc,
  },
  'cloudflare-token': {
    title: 'Cloudflare user API token',
    markdown: cloudflareTokenDoc,
  },
  'cloudflare-global-key': {
    title: 'Cloudflare Global API key',
    markdown: cloudflareGlobalKeyDoc,
  },
  ovh: {
    title: 'OVH API credentials',
    markdown: ovhDoc,
  },
  arvan: {
    title: 'Arvan Cloud API key',
    markdown: arvanDoc,
  },
  azure: {
    title: 'Azure Service Principal',
    markdown: azureDoc,
  },
  porkbun: {
    title: 'Porkbun API keys',
    markdown: porkbunDoc,
  },
}

export function providerTokenDoc(id: ProviderTokenDocId) {
  return docs[id]
}