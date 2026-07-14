import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'

type ServerLink = {
  server_id: string
  project_id: string
  role?: string | null
}

type PersonLink = {
  project_id: string
  person_id: string
  role?: string | null
}

type DomainLink = {
  project_id: string
  domain_id: string
  role?: string | null
}

type DnsRecordLink = {
  project_id: string
  dns_record_id: string
  role?: string | null
}

type TagAssignment = {
  tag_id: string
  taggable_type: string
  taggable_id: string
}

type LinkedRecord = Record<string, unknown> & { _linkRole?: string | null }

export type ProjectDetail = {
  project: Record<string, unknown>
  servers: LinkedRecord[]
  people: LinkedRecord[]
  domains: LinkedRecord[]
  dnsRecords: LinkedRecord[]
  tags: Record<string, unknown>[]
  servicesByServer: Record<string, Record<string, unknown>[]>
}

export function useProjectDetail(projectId: string | null) {
  return useQuery({
    queryKey: ['project-detail', projectId],
    enabled: projectId !== null && isEntityId(projectId),
    queryFn: async (): Promise<ProjectDetail> => {
      const id = projectId!

      const [
        project,
        serverLinks,
        peopleLinks,
        domainLinks,
        dnsRecordLinks,
        tagAssignments,
        servers,
        people,
        domains,
        dnsRecords,
        tags,
        services,
      ] = await Promise.all([
        apiGet<Record<string, unknown>>(`/api/v1/projects/${id}`),
        apiGet<ServerLink[]>(`/api/v1/server-projects?project_id=${id}`),
        apiGet<PersonLink[]>(`/api/v1/project-people?project_id=${id}`),
        apiGet<DomainLink[]>(`/api/v1/project-domains?project_id=${id}`),
        apiGet<DnsRecordLink[]>(`/api/v1/project-dns-records?project_id=${id}`),
        apiGet<TagAssignment[]>(
          `/api/v1/tag-assignments?taggable_type=projects&taggable_id=${id}`,
        ),
        apiGet<Record<string, unknown>[]>('/api/v1/servers'),
        apiGet<Record<string, unknown>[]>('/api/v1/people'),
        apiGet<Record<string, unknown>[]>('/api/v1/domains'),
        apiGet<Record<string, unknown>[]>('/api/v1/dns-records'),
        apiGet<Record<string, unknown>[]>('/api/v1/tags'),
        apiGet<Record<string, unknown>[]>('/api/v1/server-services'),
      ])

      const serverMap = new Map(
        servers.flatMap((server) => {
          const serverId = entityIdFrom(server.id)
          return serverId ? [[serverId, server] as const] : []
        }),
      )
      const peopleMap = new Map(
        people.flatMap((person) => {
          const personId = entityIdFrom(person.id)
          return personId ? [[personId, person] as const] : []
        }),
      )
      const domainMap = new Map(
        domains.flatMap((domain) => {
          const domainId = entityIdFrom(domain.id)
          return domainId ? [[domainId, domain] as const] : []
        }),
      )
      const dnsRecordMap = new Map(
        dnsRecords.flatMap((record) => {
          const recordId = entityIdFrom(record.id)
          return recordId ? [[recordId, record] as const] : []
        }),
      )
      const tagMap = new Map(
        tags.flatMap((tag) => {
          const tagId = entityIdFrom(tag.id)
          return tagId ? [[tagId, tag] as const] : []
        }),
      )

      const servicesByServer: Record<string, Record<string, unknown>[]> = {}
      for (const service of services) {
        const serverId = entityIdFrom(service.server_id)
        if (!serverId) {
          continue
        }
        servicesByServer[serverId] ??= []
        servicesByServer[serverId].push(service)
      }

      const linkedServers: LinkedRecord[] = serverLinks.flatMap((link) => {
        const server = serverMap.get(link.server_id)
        if (!server) {
          return []
        }
        return [{ ...server, _linkRole: link.role ?? null }]
      })

      const linkedPeople: LinkedRecord[] = peopleLinks.flatMap((link) => {
        const person = peopleMap.get(link.person_id)
        if (!person) {
          return []
        }
        return [{ ...person, _linkRole: link.role ?? null }]
      })

      const linkedDomains: LinkedRecord[] = domainLinks.flatMap((link) => {
        const domain = domainMap.get(link.domain_id)
        if (!domain) {
          return []
        }
        return [{ ...domain, _linkRole: link.role ?? null }]
      })

      const linkedDnsRecords: LinkedRecord[] = dnsRecordLinks.flatMap((link) => {
        const record = dnsRecordMap.get(link.dns_record_id)
        if (!record) {
          return []
        }
        return [{ ...record, _linkRole: link.role ?? null }]
      })

      const linkedTags = tagAssignments
        .map((assignment) => tagMap.get(assignment.tag_id))
        .filter((tag): tag is Record<string, unknown> => tag !== undefined)

      return {
        project,
        servers: linkedServers,
        people: linkedPeople,
        domains: linkedDomains,
        dnsRecords: linkedDnsRecords,
        tags: linkedTags,
        servicesByServer,
      }
    },
  })
}