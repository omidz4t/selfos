import { useQuery } from '@tanstack/react-query'

import {
  fetchLiveLinodeInstances,
  fetchLinodeInstanceStats,
  fetchLinodeInstanceTransfer,
  fetchLinodeManagerInstanceDnsPreview,
  fetchLinodeManagerInstanceDomainPreview,
  fetchLinodeManagerAccounts,
} from '@/lib/linode-manager-api'

export function useLinodeManagerAccounts() {
  return useQuery({
    queryKey: ['linode-manager-accounts'],
    queryFn: fetchLinodeManagerAccounts,
  })
}

export function useLinodeManagerInstances(accountId: string | undefined) {
  return useQuery({
    queryKey: ['linode-manager-instances', accountId ?? ''],
    queryFn: () => fetchLiveLinodeInstances(accountId!),
    enabled: Boolean(accountId),
    staleTime: 15_000,
  })
}

export function useLinodeManagerInstanceStats(
  accountId: string | undefined,
  instanceId: string | undefined,
) {
  return useQuery({
    queryKey: ['linode-manager-instance-stats', accountId ?? '', instanceId ?? ''],
    queryFn: () => fetchLinodeInstanceStats(accountId!, instanceId!),
    enabled: Boolean(accountId && instanceId),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
}

export function useLinodeManagerInstanceTransfer(
  accountId: string | undefined,
  instanceId: string | undefined,
) {
  return useQuery({
    queryKey: [
      'linode-manager-instance-transfer',
      accountId ?? '',
      instanceId ?? '',
    ],
    queryFn: () => fetchLinodeInstanceTransfer(accountId!, instanceId!),
    enabled: Boolean(accountId && instanceId),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
}

export function useLinodeManagerInstanceDnsPreview(
  accountId: string | undefined,
  instanceId: string | undefined,
  ipv4?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      'linode-manager-instance-dns-preview',
      accountId ?? '',
      instanceId ?? '',
      ipv4?.trim() ?? '',
    ],
    queryFn: () =>
      fetchLinodeManagerInstanceDnsPreview(accountId!, instanceId!, ipv4),
    enabled: Boolean(enabled && accountId && instanceId),
    staleTime: 30_000,
  })
}

export function useLinodeManagerInstanceDomainPreview(
  accountId: string | undefined,
  instanceId: string | undefined,
  ipv4?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      'linode-manager-instance-domain-preview',
      accountId ?? '',
      instanceId ?? '',
      ipv4?.trim() ?? '',
    ],
    queryFn: () =>
      fetchLinodeManagerInstanceDomainPreview(accountId!, instanceId!, ipv4),
    enabled: Boolean(enabled && accountId && instanceId),
    staleTime: 30_000,
  })
}