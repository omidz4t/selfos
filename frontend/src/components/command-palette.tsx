import * as React from 'react'
import {
  IconApi,
  IconBrandCloudflare,
  IconCirclePlus,
  IconCloud,
  IconCoin,
  IconDashboard,
  IconDatabase,
  IconDeviceDesktop,
  IconFolder,
  IconGlobe,
  IconLink,
  IconMapPin,
  IconMoon,
  IconServer,
  IconSun,
  IconTag,
  IconTerminal2,
  IconUsers,
  IconWorld,
  type Icon,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTheme } from 'next-themes'

import { ArvanBrandIcon } from '@/lib/arvan-brand'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import { sections } from '@/sections'
import { useCommandPalette } from '@/hooks/use-command-palette'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import { apiGet } from '@/lib/api'
import { entityRecordRoute } from '@/lib/entity-record-route'
import {
  fetchGlobalSearch,
  globalSearchHasResults,
  serverHasMapCoordinates,
} from '@/lib/global-search-api'
import { sectionRoute } from '@/lib/section-route'
import { formatSshCommand, serverLabel, serverSshConfig } from '@/lib/ssh-ws'
import { cn } from '@/lib/utils'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

function buildSectionGroups() {
  const groups = [...new Set(sections.map((section) => section.group))]
  return groups.map((group) => ({
    group,
    items: sections.filter((section) => section.group === group),
  }))
}

const groupIcons: Record<string, Icon> = {
  Core: IconDatabase,
  People: IconUsers,
  Websites: IconWorld,
  Domains: IconBrandCloudflare,
  Servers: IconServer,
  Finance: IconCoin,
  Relations: IconLink,
  Meta: IconTag,
}

function matchesPaletteQuery(query: string, parts: string[]): boolean {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return true
  }
  const haystack = parts.join(' ').toLowerCase()
  // Prefer full-phrase match; also allow every token to appear (order-independent).
  if (haystack.includes(normalized)) {
    return true
  }
  const tokens = normalized.split(/\s+/).filter(Boolean)
  return tokens.length > 0 && tokens.every((token) => haystack.includes(token))
}

function filterServers(
  servers: Record<string, unknown>[],
  query: string,
): Record<string, unknown>[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return servers
  }

  return servers.filter((server) => {
    const haystack = [
      server.name,
      server.hostname,
      server.ipv4,
      server.region,
      server.country_code,
      server.status,
      server.ssh_user,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(normalized)
  })
}

export function CommandPalette() {
  const { open, setOpen } = useCommandPalette()
  const navigate = useNavigate()
  const openSshSession = useOpenSshSession()
  const { theme, setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const trimmedQuery = query.trim()
  const connectMode = /^\/connect\b/i.test(trimmedQuery)
  const connectSearch = connectMode
    ? query.replace(/^\/connect\s*/i, '').trim()
    : ''
  const searching = !connectMode && trimmedQuery.length > 0
  const showCreateActions =
    searching && /new|create|add|\+/i.test(trimmedQuery)
  const sectionGroups = React.useMemo(() => buildSectionGroups(), [])

  const { data: globalSearch, isFetching: globalSearchLoading } = useQuery({
    queryKey: ['global-search', trimmedQuery],
    queryFn: () => fetchGlobalSearch(trimmedQuery),
    enabled: open && searching,
    staleTime: 10_000,
  })

  const filteredSectionGroups = React.useMemo(() => {
    if (!searching) {
      return sectionGroups
    }
    return sectionGroups
      .map(({ group, items }) => ({
        group,
        items: items.filter((section) =>
          matchesPaletteQuery(trimmedQuery, [
            group,
            section.title,
            section.id,
          ]),
        ),
      }))
      .filter((entry) => entry.items.length > 0)
  }, [searching, sectionGroups, trimmedQuery])

  const hasGlobalHits = globalSearch
    ? globalSearchHasResults(globalSearch)
    : false
  const hasSectionHits = filteredSectionGroups.length > 0
  const showConnectAction = !searching
    ? true
    : matchesPaletteQuery(trimmedQuery, [
        'connect',
        'ssh',
        'terminal',
        'server',
        '/connect',
      ])

  type PaletteAction = {
    id: string
    value: string
    keywords: string[]
    label: string
    description?: string
  }

  const placeActions = React.useMemo<PaletteAction[]>(
    () => [
      {
        id: 'dashboard',
        value: 'dashboard home overview',
        keywords: ['dashboard', 'home', 'overview'],
        label: 'Dashboard',
        description: 'SelfOS / Home',
      },
      {
        id: 'project-manager',
        value: 'projects manager project portfolio',
        keywords: ['projects', 'manager', 'project', 'portfolio'],
        label: 'Projects',
        description: 'Project manager workspace',
      },
      {
        id: 'dns-manager',
        value: 'dns manager domains cloudflare porkbun arvan',
        keywords: [
          'dns',
          'manager',
          'domains',
          'cloudflare',
          'porkbun',
          'arvan',
        ],
        label: 'DNS Manager',
        description: 'Live Cloudflare, Porkbun & Arvan DNS',
      },
      {
        id: 'linode-manager',
        value: 'linode manager servers instances',
        keywords: ['linode', 'manager', 'servers', 'instances'],
        label: 'Linode Manager',
        description: 'Live Linode instances',
      },
      {
        id: 'arvan-manager',
        value: 'arvan manager servers cloud iran',
        keywords: ['arvan', 'manager', 'servers', 'cloud', 'cdn'],
        label: 'Arvan Manager',
        description: 'Live Arvan Cloud servers',
      },
    ],
    [],
  )

  // Static list — do not close over theme state here (avoids TDZ / init order bugs).
  const appearanceActions = React.useMemo<PaletteAction[]>(
    () => [
      {
        id: 'toggle-theme',
        value: 'toggle dark mode light mode theme appearance switch',
        keywords: [
          'dark',
          'light',
          'theme',
          'mode',
          'appearance',
          'toggle',
          'switch',
        ],
        label: 'Toggle dark mode',
        description: 'Switch between light and dark theme',
      },
      {
        id: 'light',
        value: 'light mode theme appearance bright day',
        keywords: ['light', 'theme', 'mode', 'appearance', 'bright', 'day'],
        label: 'Light mode',
      },
      {
        id: 'dark',
        value: 'dark mode theme appearance night black',
        keywords: ['dark', 'theme', 'mode', 'appearance', 'night', 'black'],
        label: 'Dark mode',
      },
      {
        id: 'system',
        value: 'system theme appearance auto default',
        keywords: ['system', 'theme', 'mode', 'appearance', 'auto', 'default'],
        label: 'System theme',
      },
    ],
    [],
  )

  const linkActions = React.useMemo<PaletteAction[]>(
    () => [
      {
        id: 'api-docs',
        value: 'api docs swagger openapi documentation',
        keywords: ['api', 'docs', 'swagger', 'openapi', 'documentation'],
        label: 'API Docs',
      },
      {
        id: 'openapi-json',
        value: 'openapi json schema api',
        keywords: ['openapi', 'json', 'schema', 'api'],
        label: 'OpenAPI JSON',
      },
    ],
    [],
  )

  const filteredPlaceActions = React.useMemo(() => {
    if (!searching) {
      return placeActions
    }
    return placeActions.filter((action) =>
      matchesPaletteQuery(trimmedQuery, [
        action.label,
        action.description ?? '',
        action.value,
        ...action.keywords,
      ]),
    )
  }, [placeActions, searching, trimmedQuery])

  const filteredAppearanceActions = React.useMemo(() => {
    if (!searching) {
      return appearanceActions
    }
    return appearanceActions.filter((action) =>
      matchesPaletteQuery(trimmedQuery, [
        action.label,
        action.description ?? '',
        action.value,
        ...action.keywords,
      ]),
    )
  }, [appearanceActions, searching, trimmedQuery])

  const filteredLinkActions = React.useMemo(() => {
    if (!searching) {
      return linkActions
    }
    return linkActions.filter((action) =>
      matchesPaletteQuery(trimmedQuery, [
        action.label,
        action.description ?? '',
        action.value,
        ...action.keywords,
      ]),
    )
  }, [linkActions, searching, trimmedQuery])

  const hasActionHits =
    showConnectAction ||
    filteredPlaceActions.length > 0 ||
    filteredAppearanceActions.length > 0 ||
    filteredLinkActions.length > 0 ||
    showCreateActions

  const { data: servers = [] } = useQuery({
    queryKey: ['servers', 'command-palette'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/servers'),
    enabled: open && connectMode,
    staleTime: 30_000,
  })

  const filteredServers = React.useMemo(
    () => filterServers(servers, connectSearch),
    [servers, connectSearch],
  )

  React.useEffect(() => {
    setMounted(true)
  }, [])

  // Resolved after mount — only used in render (never inside early useMemos).
  const isDark = mounted && resolvedTheme === 'dark'

  function run(action: () => void) {
    setOpen(false)
    setQuery('')
    action()
  }

  function runTheme(action: () => void) {
    action()
    setQuery('')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) {
          setQuery('')
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-[rgba(15,15,15,0.35)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[680px] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]"
      >
        <DialogTitle className="sr-only">Go to folder</DialogTitle>
        <DialogDescription className="sr-only">
          Search sections, create records, or open links
        </DialogDescription>
        <Command
          shouldFilter={connectMode || searching ? false : undefined}
          className={cn(
            '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:size-4 [&_[cmdk-input-wrapper]_svg]:shrink-0 [&_[cmdk-input]]:h-11 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5 [&_[cmdk-item]_svg]:size-4 [&_[cmdk-item]_svg]:shrink-0',
            connectMode &&
              '[&_[cmdk-input-wrapper]]:border-emerald-500/30 [&_[cmdk-input-wrapper]_svg]:text-emerald-600/80',
          )}
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            className={cn(
              connectMode &&
                'rounded-md bg-emerald-500/10 px-2 font-mono text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100',
            )}
            placeholder={
              connectMode
                ? 'Search servers to connect…'
                : 'Search servers, domains, sections…'
            }
          />
          <CommandList>
            {!connectMode && searching ? (
              globalSearchLoading &&
              !hasActionHits &&
              !hasSectionHits ? (
                <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                  Searching…
                </div>
              ) : !hasGlobalHits && !hasSectionHits && !hasActionHits ? (
                <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                  No matching servers, sections, or actions.
                </div>
              ) : null
            ) : (
              <CommandEmpty>
                {connectMode
                  ? 'No matching servers.'
                  : 'No matching folders or sections.'}
              </CommandEmpty>
            )}

            {connectMode ? (
              <CommandGroup heading="Connect">
                {filteredServers.map((server) => {
                  const name = String(server.name || server.hostname || 'Server')
                  const id = server.id
                  const config = serverSshConfig(server)

                  return (
                    <CommandItem
                      key={String(id ?? name)}
                      value={`connect ${name} ${id ?? ''}`}
                      keywords={[
                        name,
                        String(server.hostname ?? ''),
                        String(server.ipv4 ?? ''),
                      ]}
                      onSelect={() =>
                        run(() =>
                          openSshSession(serverLabel(server), config),
                        )
                      }
                    >
                      <IconTerminal2 className="text-emerald-600" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">{name}</span>
                        <span className="truncate font-mono text-xs text-muted-foreground">
                          {formatSshCommand(config)}
                        </span>
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ) : (
              <>
            {showConnectAction ? (
              <>
                <CommandGroup heading="Actions">
                  <CommandItem
                    value="connect ssh terminal /connect"
                    keywords={[
                      'connect',
                      'ssh',
                      'terminal',
                      'server',
                      '/connect',
                    ]}
                    onSelect={() => setQuery('/connect ')}
                  >
                    <IconTerminal2 className="text-emerald-600" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">
                        Connect to server
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        Open SSH terminal for a server
                      </span>
                    </div>
                    <CommandShortcut>/connect</CommandShortcut>
                  </CommandItem>
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {searching && globalSearch && globalSearch.servers.length > 0 ? (
              <>
                <CommandGroup heading="Servers">
                  {globalSearch.servers.map((server) => {
                    const onMap = serverHasMapCoordinates(server)
                    return (
                      <CommandItem
                        key={server.id}
                        value={`server ${server.name} ${server.id} ${server.ipv4 ?? ''}`}
                        onSelect={() =>
                          run(() =>
                            navigate(
                              entityRecordRoute('servers', server.id),
                            ),
                          )
                        }
                      >
                        <IconServer className="text-blue-500" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">
                            {server.name}
                          </span>
                          <span className="truncate font-mono text-xs text-muted-foreground">
                            {[server.ipv4, server.region]
                              .filter(Boolean)
                              .join(' · ') || server.id}
                          </span>
                        </div>
                        {onMap ? (
                          <button
                            type="button"
                            title="Show on dashboard map"
                            className="mr-1 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              run(() =>
                                navigate({
                                  to: '/',
                                  search: { mapServer: server.id },
                                }),
                              )
                            }}
                          >
                            <IconMapPin className="size-3.5" stroke={1.75} />
                            <span className="sr-only">Show on map</span>
                          </button>
                        ) : null}
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {searching && globalSearch && globalSearch.domains.length > 0 ? (
              <>
                <CommandGroup heading="Domains">
                  {globalSearch.domains.map((domain) => (
                    <CommandItem
                      key={domain.id}
                      value={`domain ${domain.name} ${domain.id}`}
                      onSelect={() =>
                        run(() =>
                          navigate(entityRecordRoute('domains', domain.id)),
                        )
                      }
                    >
                      <IconGlobe className="text-orange-500" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {domain.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          Domain · {domain.status || 'unknown'}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {searching && globalSearch && globalSearch.websites.length > 0 ? (
              <>
                <CommandGroup heading="Websites">
                  {globalSearch.websites.map((website) => (
                    <CommandItem
                      key={website.id}
                      value={`website ${website.name} ${website.url ?? ''} ${website.id}`}
                      onSelect={() =>
                        run(() =>
                          navigate(
                            entityRecordRoute('websites', website.id),
                          ),
                        )
                      }
                    >
                      <IconWorld className="text-sky-500" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {website.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {website.url || website.id}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {searching && globalSearch && globalSearch.projects.length > 0 ? (
              <>
                <CommandGroup heading="Projects">
                  {globalSearch.projects.map((project) => (
                    <CommandItem
                      key={project.id}
                      value={`project ${project.name} ${project.id}`}
                      onSelect={() =>
                        run(() =>
                          navigate(
                            entityRecordRoute('projects', project.id),
                          ),
                        )
                      }
                    >
                      <IconFolder className="text-violet-500" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {project.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          Project · {project.status}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {searching && globalSearch && globalSearch.people.length > 0 ? (
              <>
                <CommandGroup heading="People">
                  {globalSearch.people.map((person) => (
                    <CommandItem
                      key={person.id}
                      value={`person ${person.full_name} ${person.email ?? ''} ${person.id}`}
                      onSelect={() =>
                        run(() =>
                          navigate(entityRecordRoute('people', person.id)),
                        )
                      }
                    >
                      <IconUsers className="text-pink-500" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {person.full_name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {person.email || person.id}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {filteredPlaceActions.length > 0 ? (
              <>
                <CommandGroup heading="Places">
                  {filteredPlaceActions.map((action) => {
                    if (action.id === 'dashboard') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() => run(() => navigate({ to: '/' }))}
                        >
                          <IconDashboard className="text-blue-500" />
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">
                              {action.label}
                            </span>
                            {action.description ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {action.description}
                              </span>
                            ) : null}
                          </div>
                          <CommandShortcut>/</CommandShortcut>
                        </CommandItem>
                      )
                    }
                    if (action.id === 'project-manager') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() =>
                            run(() => navigate({ to: '/projects/manager' }))
                          }
                        >
                          <IconFolder className="text-emerald-600 dark:text-emerald-400" />
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">
                              {action.label}
                            </span>
                            {action.description ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {action.description}
                              </span>
                            ) : null}
                          </div>
                        </CommandItem>
                      )
                    }
                    if (action.id === 'dns-manager') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() =>
                            run(() => navigate({ to: '/domains/dns-manager' }))
                          }
                        >
                          <CloudflareBrandIcon size="md" />
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">
                              {action.label}
                            </span>
                            {action.description ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {action.description}
                              </span>
                            ) : null}
                          </div>
                        </CommandItem>
                      )
                    }
                    if (action.id === 'linode-manager') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() =>
                            run(() =>
                              navigate({ to: '/servers/linode-manager' }),
                            )
                          }
                        >
                          <LinodeBrandIcon size="md" />
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">
                              {action.label}
                            </span>
                            {action.description ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {action.description}
                              </span>
                            ) : null}
                          </div>
                        </CommandItem>
                      )
                    }
                    return (
                      <CommandItem
                        key={action.id}
                        value={action.value}
                        keywords={action.keywords}
                        onSelect={() =>
                          run(() => navigate({ to: '/servers/arvan-manager' }))
                        }
                      >
                        <ArvanBrandIcon size="md" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">
                            {action.label}
                          </span>
                          {action.description ? (
                            <span className="truncate text-xs text-muted-foreground">
                              {action.description}
                            </span>
                          ) : null}
                        </div>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            {(searching ? filteredSectionGroups : sectionGroups).map(
              ({ group, items }) => {
          const GroupIcon = groupIcons[group] ?? IconFolder
              return (
                <CommandGroup key={group} heading={group}>
                  {items.map((section) => (
                    <CommandItem
                  key={section.id}
                  value={`${group} ${section.title} ${section.id}`}
                  keywords={[group, section.id, section.title]}
                  onSelect={() =>
                    run(() => navigate(sectionRoute(section.id)))
                  }
                    >
                      <GroupIcon className="text-blue-500" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {section.title}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {group} / {section.id}
                        </span>
                      </div>
                      <CommandShortcut>/{section.id}</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )
            })}

            {showCreateActions ? (
              <>
                <CommandSeparator />
                <CommandGroup heading="New Item">
                  {sectionGroups.flatMap(({ items }) =>
                    items.map((section) => (
                      <CommandItem
                    key={`new-${section.id}`}
                    value={`new create ${section.title} ${section.id}`}
                    keywords={[
                      'new',
                      'create',
                      'add',
                      section.title,
                      section.id,
                    ]}
                    onSelect={() =>
                      run(() =>
                        navigate(sectionRoute(section.id, { add: '1' })),
                      )
                    }
                      >
                        <IconCirclePlus className="text-emerald-600" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">
                            New {section.title}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            Create in {section.id}
                          </span>
                        </div>
                      </CommandItem>
                    )),
                  )}
                </CommandGroup>
              </>
            ) : null}

            {filteredAppearanceActions.length > 0 ? (
              <>
                <CommandSeparator />
                <CommandGroup heading="Appearance">
                  {filteredAppearanceActions.map((action) => {
                    if (action.id === 'toggle-theme') {
                      const toggleDescription = isDark
                        ? 'Switch to light theme'
                        : 'Switch to dark theme'
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() =>
                            runTheme(() =>
                              setTheme(isDark ? 'light' : 'dark'),
                            )
                          }
                        >
                          {isDark ? (
                            <IconSun className="text-amber-500" />
                          ) : (
                            <IconMoon className="text-indigo-500" />
                          )}
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">
                              {action.label}
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              {toggleDescription}
                            </span>
                          </div>
                          <CommandShortcut>
                            {mounted ? (isDark ? 'Light' : 'Dark') : '…'}
                          </CommandShortcut>
                        </CommandItem>
                      )
                    }
                    if (action.id === 'light') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() => runTheme(() => setTheme('light'))}
                        >
                          <IconSun className="text-amber-500" />
                          <span>{action.label}</span>
                          {mounted && theme === 'light' ? (
                            <CommandShortcut>Active</CommandShortcut>
                          ) : null}
                        </CommandItem>
                      )
                    }
                    if (action.id === 'dark') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() => runTheme(() => setTheme('dark'))}
                        >
                          <IconMoon className="text-indigo-500" />
                          <span>{action.label}</span>
                          {mounted && theme === 'dark' ? (
                            <CommandShortcut>Active</CommandShortcut>
                          ) : null}
                        </CommandItem>
                      )
                    }
                    return (
                      <CommandItem
                        key={action.id}
                        value={action.value}
                        keywords={action.keywords}
                        onSelect={() => runTheme(() => setTheme('system'))}
                      >
                        <IconDeviceDesktop className="text-muted-foreground" />
                        <span>{action.label}</span>
                        {mounted && theme === 'system' ? (
                          <CommandShortcut>Active</CommandShortcut>
                        ) : null}
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              </>
            ) : null}

            {filteredLinkActions.length > 0 ? (
              <>
                <CommandSeparator />
                <CommandGroup heading="Links">
                  {filteredLinkActions.map((action) => {
                    if (action.id === 'api-docs') {
                      return (
                        <CommandItem
                          key={action.id}
                          value={action.value}
                          keywords={action.keywords}
                          onSelect={() =>
                            run(() => window.open('/swagger-ui/', '_blank'))
                          }
                        >
                          <IconApi />
                          <span>{action.label}</span>
                          <CommandShortcut>↗</CommandShortcut>
                        </CommandItem>
                      )
                    }
                    return (
                      <CommandItem
                        key={action.id}
                        value={action.value}
                        keywords={action.keywords}
                        onSelect={() =>
                          run(() =>
                            window.open('/api-docs/openapi.json', '_blank'),
                          )
                        }
                      >
                        <IconCloud />
                        <span>{action.label}</span>
                        <CommandShortcut>↗</CommandShortcut>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              </>
            ) : null}
              </>
            )}
          </CommandList>

          <div className="flex items-center gap-4 border-t border-border/60 bg-muted/20 px-4 py-2.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[10px]">
            ↑↓
          </kbd>
          navigate
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[10px]">
            ↵
          </kbd>
          open
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[10px]">
            esc
          </kbd>
          close
        </span>
        <span className="ml-auto inline-flex items-center gap-1">
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[10px]">
            Ctrl
          </kbd>
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[10px]">
            K
          </kbd>
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}