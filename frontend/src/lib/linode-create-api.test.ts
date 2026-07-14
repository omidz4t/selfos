import { describe, expect, it } from 'vitest'

import { linodePlanClass, plansForTab } from '@/lib/linode-create-api'

describe('linode-create-api', () => {
  it('reads plan class from API field name', () => {
    expect(linodePlanClass({ class: 'nanode' })).toBe('nanode')
    expect(linodePlanClass({ class: '', class_name: 'standard' })).toBe(
      'standard',
    )
  })

  it('filters shared tab plans by class', () => {
    const plans = [
      {
        id: 'g6-nanode-1',
        label: 'Nanode 1GB',
        class: 'nanode',
        memory: 1024,
        vcpus: 1,
        disk: 25600,
        transfer: 1000,
        price: { hourly: 0.0075, monthly: 5 },
        deprecated: false,
      },
      {
        id: 'g6-dedicated-2',
        label: 'Dedicated 4GB',
        class: 'dedicated',
        memory: 4096,
        vcpus: 2,
        disk: 81920,
        transfer: 4000,
        price: { hourly: 0.054, monthly: 36 },
        deprecated: false,
      },
    ]

    const shared = plansForTab(plans, 'shared')
    expect(shared).toHaveLength(1)
    expect(shared[0]?.id).toBe('g6-nanode-1')
  })
})