import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notify } from '@/lib/notifications'
import { ApiError } from '@/lib/api'

import {
  createLiveDnsRecord,
  deleteLiveDnsRecord,
  fetchDnsManagerDomains,
  fetchLiveDnsRecords,
  updateLiveDnsRecord,
  type LiveDnsRecord,
  type UpsertDnsRecordInput,
} from '@/lib/cloudflare-dns-api'
import {
  cloudflareDnsRecordsQueryKey,
  mergeLiveDnsRecordLists,
  removeLiveDnsRecordFromList,
  upsertLiveDnsRecordInList,
} from '@/lib/cloudflare-dns-cache'

export function useCloudflareDnsDomains() {
  return useQuery({
    queryKey: ['cloudflare-dns-domains'],
    queryFn: fetchDnsManagerDomains,
  })
}

function isRateLimitedError(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false
  }
  const message = error.message.toLowerCase()
  return (
    message.includes('429') ||
    message.includes('rate limit') ||
    message.includes('10429')
  )
}

export function useCloudflareDnsRecords(domainId: string | undefined) {
  return useQuery({
    queryKey: cloudflareDnsRecordsQueryKey(domainId ?? ''),
    queryFn: () => fetchLiveDnsRecords(domainId!),
    enabled: Boolean(domainId),
    retry: (failureCount, error) =>
      isRateLimitedError(error) && failureCount < 2,
    retryDelay: (attempt) => 800 * (attempt + 1),
  })
}

export function useCloudflareDnsRecordMutations(domainId: string) {
  const queryClient = useQueryClient()
  const recordsKey = cloudflareDnsRecordsQueryKey(domainId)

  const patchRecords = (
    updater: (records: LiveDnsRecord[]) => LiveDnsRecord[],
  ) => {
    queryClient.setQueryData<LiveDnsRecord[]>(recordsKey, (current = []) =>
      updater(current),
    )
  }

  const scheduleRecordsSync = () => {
    window.setTimeout(() => {
      void fetchLiveDnsRecords(domainId)
        .then((fetched) => {
          queryClient.setQueryData<LiveDnsRecord[]>(recordsKey, (cached = []) =>
            mergeLiveDnsRecordLists(cached, fetched),
          )
        })
        .catch(() => {
          // Keep the optimistic cache if Cloudflare is still catching up.
        })
    }, 2_000)
  }

  const createMutation = useMutation({
    mutationFn: (input: UpsertDnsRecordInput) =>
      createLiveDnsRecord(domainId, input),
    onSuccess: (created) => {
      patchRecords((records) => upsertLiveDnsRecordInList(records, created))
      scheduleRecordsSync()
      notify.success('DNS record created')
    },
    onError: (error: Error) => {
      notify.error(error.message || 'Failed to create DNS record')
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({
      recordId,
      input,
    }: {
      recordId: string
      input: UpsertDnsRecordInput
    }) => updateLiveDnsRecord(domainId, recordId, input),
    onSuccess: (updated) => {
      patchRecords((records) => upsertLiveDnsRecordInList(records, updated))
      scheduleRecordsSync()
      notify.success('DNS record updated')
    },
    onError: (error: Error) => {
      notify.error(error.message || 'Failed to update DNS record')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (recordId: string) => deleteLiveDnsRecord(domainId, recordId),
    onSuccess: (_result, recordId) => {
      patchRecords((records) =>
        removeLiveDnsRecordFromList(records, recordId),
      )
      scheduleRecordsSync()
      notify.success('DNS record deleted')
    },
    onError: (error: Error) => {
      notify.error(error.message || 'Failed to delete DNS record')
    },
  })

  return {
    createMutation,
    updateMutation,
    deleteMutation,
  }
}