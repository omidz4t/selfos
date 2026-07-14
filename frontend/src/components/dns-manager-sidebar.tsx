import * as React from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { IconArrowLeft, IconSearch } from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { ManagerSearchFallback } from '@/components/manager-search-fallback'
import { useArvanDnsDomains } from '@/hooks/use-arvan-dns'
import { useCloudflareDnsDomains } from '@/hooks/use-cloudflare-dns'
import { usePorkbunDnsDomains } from '@/hooks/use-porkbun-dns'
import { useManagerSearchFallback } from '@/hooks/use-manager-search-fallback'
import { ArvanBrandIcon } from '@/lib/arvan-brand'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import { mergeDnsManagerDomains } from '@/lib/dns-manager-domain'
import { PorkbunBrandIcon } from '@/lib/porkbun-brand'
import { Input } from '@/components/ui/input'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from '@/components/ui/sidebar'

export function DnsManagerSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const reduceMotion = useReducedMotion()
  const { data: cloudflareDomains = [], isLoading: cloudflareLoading } =
    useCloudflareDnsDomains()
  const { data: porkbunDomains = [], isLoading: porkbunLoading } =
    usePorkbunDnsDomains()
  const { data: arvanDomains = [], isLoading: arvanLoading } =
    useArvanDnsDomains()
  const domains = React.useMemo(
    () => mergeDnsManagerDomains(cloudflareDomains, porkbunDomains, arvanDomains),
    [cloudflareDomains, porkbunDomains, arvanDomains],
  )
  const domainsLoading = cloudflareLoading || porkbunLoading || arvanLoading
  const [search, setSearch] = React.useState('')

  const activeDomainId = React.useMemo(() => {
    const match = pathname.match(/^\/domains\/dns-manager\/([^/]+)$/)
    return match?.[1] ?? null
  }, [pathname])

  const searchActive = search.trim().length > 0

  const filteredDomains = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return domains
    }
    return domains.filter((domain) => {
      const haystack = [
        domain.name,
        domain.status,
        domain.account_email ?? '',
        domain.provider,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [domains, search])

  const {
    matchingServers,
    matchingDomains: fallbackDomains,
    isFetching: fallbackFetching,
    hasResults: hasFallbackResults,
  } = useManagerSearchFallback({ query: search })

  const sidebarFallbackServers = React.useMemo(
    () =>
      matchingServers.filter(
        (server) =>
          !filteredDomains.some((domain) => {
            const ipv4 =
              typeof server.ipv4 === 'string' ? server.ipv4.trim() : ''
            return ipv4 && domain.name.includes(ipv4)
          }),
      ),
    [filteredDomains, matchingServers],
  )

  const sidebarHasFallback =
    sidebarFallbackServers.length > 0 || fallbackDomains.length > 0

  const listKey = `${search.trim().toLowerCase()}:${filteredDomains.map((d) => d.id).join(',')}`

  return (
    <SidebarGroup className="py-2">
      <SidebarMenu className="px-2 pb-2">
        <SidebarMenuItem>
          <SidebarMenuButton asChild className="font-medium">
            <Link to="/groups/$groupId" params={{ groupId: 'domains' }}>
              <IconArrowLeft className="size-4" />
              <span>Back to Domains</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
      <SidebarGroupLabel className="flex items-center gap-2">
        <CloudflareBrandIcon size="md" />
        <PorkbunBrandIcon size="md" />
        <ArvanBrandIcon size="md" />
        DNS Manager
      </SidebarGroupLabel>
      <SidebarGroupContent className="px-2">
        <div className="relative mb-2">
          <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search domains, servers…"
            className="h-8 pl-8 text-xs"
          />
        </div>
        <SidebarMenu className="relative">
          {domainsLoading ? (
            <div className="flex flex-col gap-1 px-0.5">
              {Array.from({ length: 6 }, (_, index) => (
                <SidebarMenuSkeleton key={index} showIcon />
              ))}
            </div>
          ) : (
          <AnimatePresence mode="wait" initial={false}>
            {filteredDomains.length === 0 ? (
              searchActive && fallbackFetching ? (
                <SidebarMenuItem key="fallback-loading">
                  <p className="px-2 py-3 text-xs text-muted-foreground">
                    Searching servers and domains…
                  </p>
                </SidebarMenuItem>
              ) : sidebarHasFallback ? (
                <SidebarMenuItem key="fallback">
                  <ManagerSearchFallback
                    compact
                    servers={sidebarFallbackServers}
                    domains={fallbackDomains}
                    title="Matching in SelfOS"
                    description="No domains in the sidebar matched. These records match your search."
                  />
                </SidebarMenuItem>
              ) : (
                <SidebarMenuItem key="empty">
                  <motion.p
                    initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="px-2 py-3 text-xs text-muted-foreground"
                  >
                    {domains.length === 0
                      ? 'No Cloudflare-, Porkbun-, or Arvan-linked domains yet.'
                      : 'No domains or servers match your search.'}
                  </motion.p>
                </SidebarMenuItem>
              )
            ) : (
              filteredDomains.map((domain, index) => {
                const isActive = activeDomainId === domain.id
                const ProviderIcon =
                  domain.provider === 'porkbun'
                    ? PorkbunBrandIcon
                    : domain.provider === 'arvan'
                      ? ArvanBrandIcon
                      : CloudflareBrandIcon
                return (
                  <SidebarMenuItem
                    key={`${listKey}:${domain.id}`}
                    className="relative"
                  >
                    {isActive && !reduceMotion ? (
                      <motion.span
                        layoutId="dns-manager-active-domain"
                        className="absolute inset-0 rounded-md bg-sidebar-accent"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 34,
                        }}
                      />
                    ) : null}
                    <motion.div
                      className="relative z-10"
                      initial={
                        reduceMotion ? false : { opacity: 0, x: 10 }
                      }
                      animate={{ opacity: 1, x: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0, x: -6 }}
                      transition={{
                        duration: 0.2,
                        delay: reduceMotion ? 0 : index * 0.03,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={domain.name}
                        className={
                          isActive && !reduceMotion
                            ? 'bg-transparent hover:bg-sidebar-accent/80 data-[active=true]:bg-transparent'
                            : undefined
                        }
                      >
                        <Link
                          to="/domains/dns-manager/$domainId"
                          params={{ domainId: domain.id }}
                          activeOptions={{
                            exact: true,
                            includeSearch: false,
                          }}
                          aria-current={isActive ? 'page' : undefined}
                        >
                          <ProviderIcon />
                          <span className="truncate">{domain.name}</span>
                        </Link>
                      </SidebarMenuButton>
                    </motion.div>
                  </SidebarMenuItem>
                )
              })
            )}
          </AnimatePresence>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}