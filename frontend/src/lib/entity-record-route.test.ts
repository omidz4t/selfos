import { describe, expect, it } from 'vitest'

import {
  entityRecordRoute,
  parseEntityRecordPath,
  sectionForTaggableType,
  supportsEntityRecordPage,
} from '@/lib/entity-record-route'

describe('entity-record-route', () => {
  const recordId = 'srv_000000006a987x12oaac'

  it('supports known non-composite sections', () => {
    expect(supportsEntityRecordPage('servers')).toBe(true)
    expect(supportsEntityRecordPage('server-projects')).toBe(false)
    expect(supportsEntityRecordPage('unknown-section')).toBe(false)
  })

  it('builds tanstack record routes', () => {
    expect(entityRecordRoute('servers', recordId)).toEqual({
      to: '/$sectionId/$recordId',
      params: { sectionId: 'servers', recordId },
    })
  })

  it('parses valid entity record paths', () => {
    expect(parseEntityRecordPath(`/servers/${recordId}`)).toEqual({
      sectionId: 'servers',
      recordId,
    })
  })

  it('rejects numeric legacy paths and composite sections', () => {
    expect(parseEntityRecordPath('/servers/42')).toBeNull()
    expect(parseEntityRecordPath('/server-projects/a/b')).toBeNull()
    expect(parseEntityRecordPath('/')).toBeNull()
  })

  it('accepts seeded server record paths', () => {
    expect(parseEntityRecordPath('/servers/srv_000000006a9aui91jmyo')).toEqual({
      sectionId: 'servers',
      recordId: 'srv_000000006a9aui91jmyo',
    })
  })

  it('maps taggable types back to sections', () => {
    expect(sectionForTaggableType('servers')?.id).toBe('servers')
    expect(sectionForTaggableType('missing')).toBeUndefined()
  })
})