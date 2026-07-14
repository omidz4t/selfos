import { describe, expect, it } from 'vitest'

import {
  buildServerAccessSummaries,
  groupServerSystemdUnits,
  serverSystemdGroupSubtitle,
  serverSystemdGroupTitle,
} from '@/lib/server-systemd-unit-grouping'

describe('serverSystemdGroupTitle', () => {
  it('prefers hostname over generic name', () => {
    expect(
      serverSystemdGroupTitle({
        name: 'root',
        hostname: 'prod-vm.example.com',
        ipv4: '10.0.0.1',
      }),
    ).toBe('prod-vm.example.com')
  })
})

describe('serverSystemdGroupSubtitle', () => {
  it('shows remaining identity fields', () => {
    expect(
      serverSystemdGroupSubtitle({
        name: 'root',
        hostname: 'prod-vm.example.com',
        ipv4: '10.0.0.1',
      }),
    ).toBe('root · 10.0.0.1')
  })
})

describe('buildServerAccessSummaries', () => {
  it('maps people and usernames for a server', () => {
    const summaries = buildServerAccessSummaries(
      'srv_01234567890123456789',
      { ssh_user: 'root' },
      [
        {
          server_id: 'srv_01234567890123456789',
          person_id: 'per_01234567890123456789',
          username: 'deploy',
        },
      ],
      new Map([
        [
          'per_01234567890123456789',
          { full_name: 'Alice Example', email: 'alice@example.com' },
        ],
      ]),
    )

    expect(summaries).toEqual([
      { personLabel: 'Alice Example', username: 'deploy' },
    ])
  })

  it('falls back to default ssh user when no access rows exist', () => {
    expect(
      buildServerAccessSummaries(
        'srv_01234567890123456789',
        { ssh_user: 'root' },
        [],
        new Map(),
      ),
    ).toEqual([{ personLabel: 'Default SSH', username: 'root' }])
  })
})

describe('groupServerSystemdUnits', () => {
  it('groups units by server with identity and access metadata', () => {
    const groups = groupServerSystemdUnits(
      [
        {
          id: 'ssu_01234567890123456789',
          server_id: 'srv_01234567890123456789',
          unit_name: 'nginx.service',
        },
      ],
      [
        {
          id: 'srv_01234567890123456789',
          name: 'root',
          hostname: 'prod-vm.example.com',
          ipv4: '10.0.0.1',
          ssh_user: 'root',
        },
      ],
      [
        {
          server_id: 'srv_01234567890123456789',
          person_id: 'per_01234567890123456789',
          username: 'root',
        },
      ],
      [{ id: 'per_01234567890123456789', full_name: 'Alice Example' }],
      '',
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]?.title).toBe('prod-vm.example.com')
    expect(groups[0]?.subtitle).toBe('root · 10.0.0.1')
    expect(groups[0]?.access).toEqual([
      { personLabel: 'Alice Example', username: 'root' },
    ])
  })
})