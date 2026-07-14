import * as React from 'react'
import { IconPlus, IconSearch, IconTag, IconX } from '@tabler/icons-react'

import {
  categoryPickerOptions,
  normalizeCategory,
} from '@/lib/transaction-categories'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

type TransactionCategorySheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Categories already used on any transaction. */
  knownCategories: string[]
  currentCategory?: string | null
  /** Apply a category name, or `null` to clear this transaction only. */
  onSelect: (category: string | null) => void
  isPending?: boolean
  title?: string
}

type ListItem =
  | { kind: 'create'; label: string }
  | { kind: 'option'; label: string }

/**
 * Right-side slide-over: search / pick / create a transaction category.
 * One click on a row applies immediately and closes.
 * Arrow keys move the highlight; Enter applies the highlighted row.
 * "Clear" removes the category from this transaction only (does not delete
 * the category name from other transactions).
 */
export function TransactionCategorySheet({
  open,
  onOpenChange,
  knownCategories,
  currentCategory,
  onSelect,
  isPending = false,
  title = 'Category',
}: TransactionCategorySheetProps) {
  const [search, setSearch] = React.useState('')
  const [highlight, setHighlight] = React.useState(0)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const listRef = React.useRef<HTMLDivElement>(null)

  const hasCurrent = Boolean(
    currentCategory && normalizeCategory(currentCategory),
  )

  React.useEffect(() => {
    if (!open) {
      setSearch('')
      setHighlight(0)
      return
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 50)
    return () => window.clearTimeout(id)
  }, [open])

  const options = React.useMemo(
    () => categoryPickerOptions(knownCategories, currentCategory),
    [knownCategories, currentCategory],
  )

  const query = search.trim().toLowerCase()
  const filtered = React.useMemo(
    () =>
      query
        ? options.filter((name) => name.toLowerCase().includes(query))
        : options,
    [options, query],
  )

  const createLabel = normalizeCategory(search)
  const canCreate =
    createLabel.length > 0 &&
    !options.some(
      (name) => name.toLowerCase() === createLabel.toLowerCase(),
    )

  const items = React.useMemo((): ListItem[] => {
    const next: ListItem[] = []
    if (canCreate) next.push({ kind: 'create', label: createLabel })
    for (const name of filtered) {
      next.push({ kind: 'option', label: name })
    }
    return next
  }, [canCreate, createLabel, filtered])

  function defaultHighlightIndex(list: ListItem[]): number {
    if (list.length === 0) return 0
    const createIdx = list.findIndex((item) => item.kind === 'create')
    if (createIdx >= 0) return createIdx
    return 0
  }

  // When the filtered list changes (typing), jump to Create or the first match.
  React.useEffect(() => {
    setHighlight(defaultHighlightIndex(items))
  }, [items])

  // Scroll active row into view.
  React.useEffect(() => {
    const root = listRef.current
    if (!root) return
    const el = root.querySelector<HTMLElement>(`[data-cat-index="${highlight}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [highlight, items])

  function apply(category: string | null) {
    if (isPending) return
    // null / empty → clear this transaction only
    const next =
      category === null || normalizeCategory(category) === ''
        ? null
        : normalizeCategory(category)
    onSelect(next)
    onOpenChange(false)
  }

  function applyItem(item: ListItem | undefined) {
    if (!item || isPending) return
    apply(item.label)
  }

  function clearThisTransaction(event?: React.SyntheticEvent) {
    event?.preventDefault()
    event?.stopPropagation()
    if (isPending) return
    onSelect(null)
    onOpenChange(false)
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (isPending) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (items.length === 0) return
      setHighlight((prev) => Math.min(items.length - 1, prev + 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length === 0) return
      setHighlight((prev) => Math.max(0, prev - 1))
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      if (items.length > 0) setHighlight(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      if (items.length > 0) setHighlight(items.length - 1)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const item = items[highlight]
      if (item) {
        applyItem(item)
        return
      }
      if (canCreate) apply(createLabel)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-sm"
      >
        <SheetHeader className="border-b border-border/60 px-4 py-3 text-left">
          <SheetTitle className="text-base">{title}</SheetTitle>
        </SheetHeader>

        <div className="border-b border-border/60 px-4 py-3">
          <div className="relative">
            <IconSearch className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              ref={inputRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Search or type a new category…"
              className="pl-8"
              disabled={isPending}
              role="combobox"
              aria-expanded={open}
              aria-controls="tx-category-listbox"
              aria-activedescendant={
                items[highlight]
                  ? `tx-category-option-${highlight}`
                  : undefined
              }
              autoComplete="off"
            />
          </div>
          {canCreate ? (
            <p className="mt-2 text-[11px] text-muted-foreground">
              ↑↓ to move · Enter to create “{createLabel}”
            </p>
          ) : items.length > 0 ? (
            <p className="mt-2 text-[11px] text-muted-foreground">
              ↑↓ to move · Enter to select
            </p>
          ) : null}
        </div>

        {hasCurrent ? (
          <div className="border-b border-border/60 px-4 py-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              className="h-9 w-full justify-start gap-2 border-dashed text-muted-foreground hover:border-rose-500/40 hover:bg-rose-500/5 hover:text-rose-700 dark:hover:text-rose-300"
              onClick={clearThisTransaction}
              onPointerDown={(event) => {
                // Keep focus from jumping to the search input mid-click.
                event.stopPropagation()
              }}
            >
              <IconX className="size-3.5" />
              <span className="min-w-0 flex-1 truncate text-left">
                Clear category
                <span className="ml-1 font-normal text-muted-foreground">
                  (this transaction only)
                </span>
              </span>
            </Button>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Removes “{normalizeCategory(currentCategory ?? '')}” from this
              transaction. Other transactions keep their category.
            </p>
          </div>
        ) : null}

        <div
          ref={listRef}
          id="tx-category-listbox"
          role="listbox"
          className="min-h-0 flex-1 overflow-y-auto px-2 py-2"
        >
          {items.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              {hasCurrent
                ? 'Type to search or create another category'
                : 'No matches'}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {items.map((item, index) => {
                const active = index === highlight
                if (item.kind === 'create') {
                  return (
                    <li key="__create" role="presentation">
                      <Button
                        type="button"
                        id={`tx-category-option-${index}`}
                        data-cat-index={index}
                        role="option"
                        aria-selected={active}
                        variant="ghost"
                        disabled={isPending}
                        className={cn(
                          'h-9 w-full justify-start gap-2 px-2 font-medium',
                          active && 'bg-muted',
                        )}
                        onMouseEnter={() => setHighlight(index)}
                        onClick={() => apply(item.label)}
                      >
                        <IconPlus className="size-3.5 text-primary" />
                        Create “{item.label}”
                      </Button>
                    </li>
                  )
                }

                const selected =
                  hasCurrent &&
                  normalizeCategory(currentCategory ?? '').toLowerCase() ===
                    item.label.toLowerCase()
                return (
                  <li key={item.label} role="presentation">
                    <Button
                      type="button"
                      id={`tx-category-option-${index}`}
                      data-cat-index={index}
                      role="option"
                      aria-selected={active || selected}
                      variant="ghost"
                      disabled={isPending}
                      className={cn(
                        'h-9 w-full justify-start gap-2 px-2',
                        (active || selected) && 'bg-muted',
                        selected && 'font-medium',
                      )}
                      onMouseEnter={() => setHighlight(index)}
                      onClick={() => apply(item.label)}
                    >
                      <IconTag className="size-3.5 text-muted-foreground" />
                      <span className="truncate">{item.label}</span>
                      {selected ? (
                        <span className="ml-auto text-[10px] text-muted-foreground">
                          current
                        </span>
                      ) : null}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

type TransactionCategoryButtonProps = {
  category?: string | null
  knownCategories: string[]
  onSelect: (category: string | null) => void
  isPending?: boolean
  className?: string
  /** Compact chip style for dense lists. */
  size?: 'sm' | 'default'
}

/** One-click trigger + sheet for assigning a transaction category. */
export function TransactionCategoryButton({
  category,
  knownCategories,
  onSelect,
  isPending = false,
  className,
  size = 'sm',
}: TransactionCategoryButtonProps) {
  const [open, setOpen] = React.useState(false)
  // Optimistic display so clear/set updates the chip immediately.
  const [localCategory, setLocalCategory] = React.useState<string | null>(
    category ? normalizeCategory(category) : null,
  )

  React.useEffect(() => {
    setLocalCategory(category ? normalizeCategory(category) : null)
  }, [category])

  const label = localCategory ? normalizeCategory(localCategory) : ''

  function handleSelect(next: string | null) {
    const normalized =
      next === null || normalizeCategory(next) === ''
        ? null
        : normalizeCategory(next)
    setLocalCategory(normalized)
    onSelect(normalized)
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        className={cn(
          // Fixed width so every category chip lines up in the list.
          'justify-start gap-1 overflow-hidden',
          size === 'sm' && 'h-7 w-[7.5rem] shrink-0 px-2 text-[11px]',
          size === 'default' && 'h-8 w-[8.5rem] shrink-0 px-2.5 text-xs',
          !label && 'text-muted-foreground',
          className,
        )}
        title={label ? `Category: ${label}` : 'Set category'}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setOpen(true)
        }}
      >
        <IconTag className="size-3.5 shrink-0 opacity-70" stroke={1.75} />
        <span className="min-w-0 flex-1 truncate text-left">
          {label || 'Category'}
        </span>
      </Button>
      <TransactionCategorySheet
        open={open}
        onOpenChange={setOpen}
        knownCategories={knownCategories}
        currentCategory={label || null}
        onSelect={handleSelect}
        isPending={isPending}
      />
    </>
  )
}
