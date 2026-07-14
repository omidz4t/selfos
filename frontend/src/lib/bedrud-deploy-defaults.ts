import type { LinodeDeployConfig } from '@/components/linode-create-server-panel'
import { suggestUniqueDeployLabel } from '@/lib/deploy-label'
import { generateSecurePassword } from '@/lib/generate-password'
import {
  creatableLinodeRegions,
  fetchLinodeCreateImages,
  fetchLinodeCreateRegions,
  fetchLinodeCreateSshKeys,
  fetchLinodeCreateTypes,
  pickDefaultSshKeyIds,
  type LinodeRegion,
  type LinodeType,
} from '@/lib/linode-create-api'
import type { DeployAppId } from '@/lib/deployment-api'
import {
  pickPreferredDebianImage,
  pickPreferredRelayDebianImage,
} from '@/lib/linode-image-defaults'
import { pickPreferredLinodeRegion } from '@/lib/linode-region-defaults'

function regionDisplayLabel(region: LinodeRegion | undefined): string {
  if (!region) {
    return ''
  }
  const label = region.label?.trim() || region.id
  return region.country
    ? `${label}, ${region.country} (${region.id})`
    : `${label} (${region.id})`
}

function pickPlan(types: LinodeType[]): LinodeType | undefined {
  const nanode = types.find(
    (plan) =>
      !plan.deprecated &&
      (plan.id.includes('nanode') ||
        plan.label.toLowerCase().includes('nanode') ||
        (plan.memory === 1024 && plan.vcpus === 1)),
  )
  return nanode ?? types.find((plan) => !plan.deprecated) ?? types[0]
}

export async function buildDeployDefaults(
  accountId: string,
  accountLabel: string,
  defaultLabel: string,
  takenLabels: string[] = [],
  appId?: DeployAppId,
): Promise<LinodeDeployConfig> {
  const [regions, images, sshKeysResponse] = await Promise.all([
    fetchLinodeCreateRegions(accountId),
    fetchLinodeCreateImages(accountId),
    fetchLinodeCreateSshKeys(accountId),
  ])

  const creatableRegions = creatableLinodeRegions(regions)
  const regionCandidates = [
    pickPreferredLinodeRegion(creatableRegions),
    ...creatableRegions,
  ].filter((entry, index, list): entry is LinodeRegion => {
    if (!entry) {
      return false
    }
    return list.findIndex((candidate) => candidate?.id === entry.id) === index
  })

  let region: LinodeRegion | undefined
  let types: LinodeType[] = []
  for (const candidate of regionCandidates) {
    try {
      const loadedTypes = await fetchLinodeCreateTypes(accountId, candidate.id)
      const availableTypes = loadedTypes.filter((plan) => !plan.deprecated)
      if (availableTypes.length === 0) {
        continue
      }
      region = candidate
      types = availableTypes
      break
    } catch {
      continue
    }
  }

  const image =
    appId === 'relay'
      ? pickPreferredRelayDebianImage(images)
      : pickPreferredDebianImage(images)
  const plan = pickPlan(types)

  if (!region || !image || !plan) {
    throw new Error('Could not load Linode defaults for deployment.')
  }

  return {
    accountId,
    accountLabel,
    region: region.id,
    regionLabel: regionDisplayLabel(region),
    image: image.id,
    imageLabel: image.label,
    instanceType: plan.id,
    planLabel: plan.label,
    label: suggestUniqueDeployLabel(defaultLabel, takenLabels),
    tags: [],
    rootPass: generateSecurePassword(),
    authorizedSshKeyIds: pickDefaultSshKeyIds(sshKeysResponse),
  }
}

export function buildBedrudDeployDefaults(
  accountId: string,
  accountLabel: string,
): Promise<LinodeDeployConfig> {
  return buildDeployDefaults(accountId, accountLabel, 'bedrud')
}