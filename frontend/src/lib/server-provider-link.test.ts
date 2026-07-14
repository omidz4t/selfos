import { describe, expect, it } from 'vitest'

import {
  forwardRelationsByField,
  resolveServerProviderBinding,
  serverProviderConsoleLink,
} from '@/lib/server-provider-link'

describe('server-provider-link', () => {
  it('resolves linode provider binding from forward relations', () => {
    const forwardByField = forwardRelationsByField([
      {
        field: 'linode_account_id',
        label: 'linode account id',
        sectionId: 'linode-accounts',
        recordId: 'lac_test',
        record: { account_email: 'ops@example.com' },
      },
    ])

    expect(resolveServerProviderBinding(forwardByField)).toEqual({
      kind: 'linode',
      field: 'linode_account_id',
      sectionId: 'linode-accounts',
      recordId: 'lac_test',
      record: { account_email: 'ops@example.com' },
      labelFields: ['account_email'],
    })
  })

  it('builds linode console url from instance id', () => {
    expect(
      serverProviderConsoleLink({
        linode_instance_id: '99771310',
      }),
    ).toEqual({
      url: 'https://cloud.linode.com/linodes/99771310',
      label: 'Linode Cloud Manager',
    })
  })

  it('builds ovh vps manager url from endpoint', () => {
    expect(
      serverProviderConsoleLink(
        { ovh_server_id: 'vps:vps123' },
        { endpoint: 'ovh-us' },
      ),
    ).toEqual({
      url: 'https://us.ovhcloud.com/manager/#/dedicated/vps/vps123',
      label: 'OVH Manager',
    })
  })

  it('builds azure portal url from vm resource id', () => {
    const vmId =
      '/subscriptions/sub/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/vm1'

    expect(serverProviderConsoleLink({ azure_vm_id: vmId })).toEqual({
      url: `https://portal.azure.com/#resource${vmId}`,
      label: 'Azure Portal',
    })
  })
})