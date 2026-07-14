import { describe, expect, it } from 'bun:test'

import {
  madmailAdminConnectHash,
  madmailAdminDashboardUrl,
  madmailAdminServicesUrl,
} from '@/lib/madmail-stats-api'

describe('madmailAdminDashboardUrl', () => {
  it('builds admin.madmail.chat connect hash from synced credentials', () => {
    const admin = {
      admin_api_url: 'https://mail.example.com/api/admin',
      admin_token:
        '00e45a1c1da7ead3ca3fa0ac3f0db36dff13ab5d510a34227d1272bdf5bfbebd',
    }

    expect(madmailAdminConnectHash(admin)).toBe(
      'eyJ0IjoiMDBlNDVhMWMxZGE3ZWFkM2NhM2ZhMGFjM2YwZGIzNmRmZjEzYWI1ZDUxMGEzNDIyN2QxMjcyYmRmNWJmYmViZCIsInUiOiJodHRwczovL21haWwuZXhhbXBsZS5jb20vYXBpL2FkbWluIn0',
    )
    expect(madmailAdminDashboardUrl(admin)).toBe(
      'https://admin.madmail.chat/#eyJ0IjoiMDBlNDVhMWMxZGE3ZWFkM2NhM2ZhMGFjM2YwZGIzNmRmZjEzYWI1ZDUxMGEzNDIyN2QxMjcyYmRmNWJmYmViZCIsInUiOiJodHRwczovL21haWwuZXhhbXBsZS5jb20vYXBpL2FkbWluIn0',
    )
  })

  it('opens the services tab with the same connect hash', () => {
    const admin = {
      admin_api_url: 'https://mail.example.com/api/admin',
      admin_token: 'secret-token',
    }
    const hash = madmailAdminConnectHash(admin)
    expect(madmailAdminServicesUrl(admin)).toBe(
      `https://admin.madmail.chat/services#${hash}`,
    )
  })

  it('returns null without token or api url', () => {
    expect(madmailAdminDashboardUrl({ admin_api_url: 'https://x/api/admin' })).toBeNull()
    expect(madmailAdminDashboardUrl({ admin_token: 'secret' })).toBeNull()
    expect(madmailAdminServicesUrl({ admin_api_url: 'https://x/api/admin' })).toBeNull()
  })
})