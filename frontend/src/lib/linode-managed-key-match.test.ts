import { describe, expect, it } from 'vitest'

import {
  isSelfOsManagedLinodeKey,
  managedKeyForLinodeKey,
  missingUploadableManagedKeys,
} from '@/lib/linode-managed-key-match'

describe('linode-managed-key-match', () => {
  const managedKeys = [
    {
      person_key_id: 'pky_1',
      person_id: 'per_1',
      key_name: 'main-me',
      on_linode: true,
      linode_key_id: 9,
      uploadable: true,
    },
    {
      person_key_id: 'pky_2',
      person_id: 'per_1',
      key_name: 'laptop',
      on_linode: false,
      linode_key_id: null,
      uploadable: true,
    },
  ]

  it('matches managed keys by linode id', () => {
    expect(
      managedKeyForLinodeKey(
        { id: 9, label: 'id_ed25519', ssh_key: 'ssh-ed25519 AAAA' },
        managedKeys,
      )?.key_name,
    ).toBe('main-me')
  })

  it('matches managed keys by label fallback', () => {
    expect(
      isSelfOsManagedLinodeKey(
        { id: 3, label: 'main-me', ssh_key: 'ssh-ed25519 BBBB' },
        managedKeys,
      ),
    ).toBe(true)
  })

  it('lists only uploadable keys missing from linode', () => {
    expect(missingUploadableManagedKeys(managedKeys)).toHaveLength(1)
    expect(missingUploadableManagedKeys(managedKeys)[0]?.key_name).toBe('laptop')
  })
})