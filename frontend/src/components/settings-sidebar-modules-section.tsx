import * as React from 'react'
import { IconLayoutSidebar, IconRestore } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useSidebarModules } from '@/hooks/use-sidebar-modules'
import {
  SIDEBAR_EXTRAS,
  countEnabledModules,
  isGroupEnabled,
  isSectionEnabled,
  sidebarModuleGroups,
} from '@/lib/sidebar-modules'
import { cn } from '@/lib/utils'

function ModuleRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  indent = false,
  icon: Icon,
}: {
  id: string
  label: string
  description?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  indent?: boolean
  icon?: React.ComponentType<{ className?: string }>
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/40',
        indent && 'ml-6 border-l border-border/50 pl-4',
      )}
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        className="mt-0.5"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-medium">
          {Icon ? <Icon className="size-4 shrink-0 text-muted-foreground" /> : null}
          {label}
        </span>
        {description ? (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  )
}

export function SettingsSidebarModulesSection() {
  const {
    state,
    ready,
    toggleGroup,
    toggleSection,
    toggleExtra,
    showAll,
  } = useSidebarModules()

  const groups = React.useMemo(() => sidebarModuleGroups(), [])
  const counts = countEnabledModules(state)
  const totalGroups = groups.length
  const totalSections = groups.reduce(
    (sum, group) => sum + group.sections.length,
    0,
  )

  if (!ready) {
    return (
      <p className="text-sm text-muted-foreground">Loading module preferences…</p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Showing {counts.groups}/{totalGroups} groups · {counts.sections}/
          {totalSections} sections in the left panel. Routes stay available via
          URL, bookmarks, and Ctrl+K.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5"
          onClick={showAll}
        >
          <IconRestore className="size-3.5" />
          Show all
        </Button>
      </div>

      <div className="space-y-1 rounded-lg border border-border/50 bg-background/50 p-2">
        <div className="mb-1 flex items-center gap-2 px-2 py-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          <IconLayoutSidebar className="size-3.5" />
          Shortcuts
        </div>
        {SIDEBAR_EXTRAS.map((extra) => (
          <ModuleRow
            key={extra.id}
            id={`sidebar-extra-${extra.id}`}
            label={extra.label}
            description={extra.description}
            checked={state.extras[extra.id] !== false}
            onCheckedChange={(checked) => toggleExtra(extra.id, checked)}
          />
        ))}
      </div>

      <div className="space-y-3">
        {groups.map((group) => {
          const groupOn = isGroupEnabled(state, group.id)
          const GroupIcon = group.icon
          const enabledCount = group.sections.filter((section) =>
            isSectionEnabled(state, section.id),
          ).length

          return (
            <div
              key={group.id}
              className="rounded-lg border border-border/50 bg-background/50 p-2"
            >
              <ModuleRow
                id={`sidebar-group-${group.id}`}
                label={group.label}
                description={`${enabledCount}/${group.sections.length} sections visible`}
                checked={groupOn}
                onCheckedChange={(checked) => toggleGroup(group.id, checked)}
                icon={GroupIcon}
              />
              <div className="mt-0.5 space-y-0.5">
                {group.sections.map((section) => (
                  <ModuleRow
                    key={section.id}
                    id={`sidebar-section-${section.id}`}
                    label={section.title}
                    checked={isSectionEnabled(state, section.id)}
                    onCheckedChange={(checked) =>
                      toggleSection(section.id, checked)
                    }
                    indent
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
