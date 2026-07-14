import type {
  LinodeManagedKeyStatus,
  LinodeSshKey,
} from '@/lib/linode-create-api'

function normalizeKeyLabel(value: string): string {
  return value.trim().toLowerCase()
}

export function managedKeyForLinodeKey(
  linodeKey: LinodeSshKey,
  managedKeys: LinodeManagedKeyStatus[],
): LinodeManagedKeyStatus | undefined {
  const byId = managedKeys.find(
    (key) => key.linode_key_id === linodeKey.id,
  )
  if (byId) {
    return byId
  }

  const label = normalizeKeyLabel(linodeKey.label)
  return managedKeys.find(
    (key) => normalizeKeyLabel(key.key_name) === label,
  )
}

export function isSelfOsManagedLinodeKey(
  linodeKey: LinodeSshKey,
  managedKeys: LinodeManagedKeyStatus[],
): boolean {
  return managedKeyForLinodeKey(linodeKey, managedKeys) !== undefined
}

export function missingUploadableManagedKeys(
  managedKeys: LinodeManagedKeyStatus[],
): LinodeManagedKeyStatus[] {
  return managedKeys.filter((key) => !key.on_linode && key.uploadable)
}