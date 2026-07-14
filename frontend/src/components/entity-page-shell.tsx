import * as React from 'react'
import type { Icon } from '@tabler/icons-react'

import { Input } from '@/components/ui/input'
import { recordTitleKey } from '@/form-builder/values'
import { useOptionalEntityEditMode } from '@/hooks/use-entity-edit-mode'
import type { Section } from '@/sections'
import { cn } from '@/lib/utils'

const ENTITY_PAGE_TITLE_CLASS =
  'text-3xl font-bold tracking-tight text-balance leading-tight sm:text-4xl md:text-4xl'

function EntityEditableTitle({ title }: { title: string }) {
  const editMode = useOptionalEntityEditMode()
  const isEditing = editMode?.isEditing ?? false
  const values = editMode?.values ?? {}
  const setValue = editMode?.setValue
  const schema = editMode?.schema
  const record = editMode?.registration?.record

  const titleField = record ? recordTitleKey(record) : undefined
  const canEdit =
    isEditing &&
    titleField !== undefined &&
    Boolean(setValue) &&
    Boolean(schema?.fields.some((field) => field.name === titleField))

  if (!canEdit || !titleField || !setValue) {
    return <h1 className={ENTITY_PAGE_TITLE_CLASS}>{title}</h1>
  }

  return (
    <Input
      value={String(values[titleField] ?? '')}
      onChange={(event) => setValue(titleField, event.target.value)}
      aria-label="Record name"
      className={cn(
        ENTITY_PAGE_TITLE_CLASS,
        'h-auto w-full max-w-full rounded-none border-transparent bg-transparent px-0 py-0 shadow-none',
        'focus-visible:border-border focus-visible:ring-1 focus-visible:ring-ring/50',
      )}
    />
  )
}

type EntityPageShellProps = {
  section: Section
  recordId: string
  title: string
  subtitle?: string
  icon: Icon
  iconImageSrc?: string | null
  headerIcon?: React.ReactNode
  iconClassName?: string
  iconStyle?: React.CSSProperties
  headerClassName?: string
  headerExtra?: React.ReactNode
  headerWrapper?: (header: React.ReactNode) => React.ReactNode
  children: React.ReactNode
  isLoading?: boolean
  error?: Error | null
}

export function EntityPageShell({
  section,
  recordId,
  title,
  subtitle,
  icon: Icon,
  iconImageSrc,
  headerIcon,
  iconClassName,
  iconStyle,
  headerClassName,
  headerExtra,
  headerWrapper,
  children,
  isLoading = false,
  error = null,
}: EntityPageShellProps) {
  return (
    <div className="min-w-0">
      <div
        className={cn(
          'border-b border-border/50 bg-muted/40',
          headerClassName,
        )}
      >
        <div className="mx-auto w-full max-w-3xl px-4 py-8 lg:px-6 lg:py-10">
          {error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
              Failed to load record: {error.message}
            </div>
          ) : isLoading ? (
            <div className="space-y-5">
              <div className="size-16 rounded-xl bg-background/60" />
              <div className="h-10 w-2/3 rounded-md bg-background/60" />
              <div className="h-4 w-1/3 rounded bg-background/40" />
            </div>
          ) : (
            (() => {
              const header = (
                <header className="space-y-5">
                  <div
                    className={cn(
                      'flex size-16 items-center justify-center rounded-xl bg-background/70 shadow-sm',
                      iconClassName,
                    )}
                    style={iconStyle}
                  >
                    {headerIcon ? (
                      headerIcon
                    ) : iconImageSrc ? (
                      <img
                        src={iconImageSrc}
                        alt=""
                        className="size-10 object-contain"
                      />
                    ) : (
                      <Icon className="size-8 text-muted-foreground" stroke={1.5} />
                    )}
                  </div>
                  <div className="space-y-2">
                    <EntityEditableTitle title={title} />
                    {subtitle ? (
                      <p className="text-base text-muted-foreground text-pretty">
                        {subtitle}
                      </p>
                    ) : null}
                    <p className="text-sm text-muted-foreground">
                      {section.title}
                      <span className="mx-1.5 text-border">·</span>#{recordId}
                    </p>
                  </div>
                  {headerExtra}
                </header>
              )
              return headerWrapper ? headerWrapper(header) : header
            })()
          )}
        </div>
      </div>

      {!error && !isLoading ? (
        <div className="mx-auto w-full max-w-3xl space-y-10 px-4 py-8 lg:px-6 lg:py-10">
          {children}
        </div>
      ) : null}
    </div>
  )
}

type EntityPropertyRowProps = {
  label: string
  children: React.ReactNode
  id?: string
  className?: string
}

export function EntityPropertyRow({
  label,
  children,
  id,
  className,
}: EntityPropertyRowProps) {
  return (
    <div
      id={id}
      className={cn(
        'grid gap-2 px-4 py-2.5 text-sm sm:grid-cols-[160px_1fr]',
        className,
      )}
    >
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

type EntityPropertiesSectionProps = {
  title?: string
  children: React.ReactNode
}

export function EntityPropertiesSection({
  title = 'Properties',
  children,
}: EntityPropertiesSectionProps) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      <div className="divide-y divide-border/50 rounded-lg border border-border/60">
        {children}
      </div>
    </section>
  )
}