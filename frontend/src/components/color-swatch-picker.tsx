import { APP_PASTEL_COLORS } from '@/lib/app-colors'
import { cn } from '@/lib/utils'

type ColorSwatchPickerProps = {
  value: string
  onChange: (color: string) => void
  allowClear?: boolean
  className?: string
}

export function ColorSwatchPicker({
  value,
  onChange,
  allowClear = false,
  className,
}: ColorSwatchPickerProps) {
  const normalizedValue = value.trim().toLowerCase()

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {APP_PASTEL_COLORS.map((color) => {
        const selected = normalizedValue === color.toLowerCase()

        return (
          <button
            key={color}
            type="button"
            aria-label={`Select color ${color}`}
            aria-pressed={selected}
            className={cn(
              'size-7 rounded-md border-[0.5px] border-black/[0.08] shadow-none transition-transform hover:scale-105 dark:border-white/[0.12]',
              selected && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
            )}
            style={{ backgroundColor: color }}
            onClick={() => onChange(color)}
          />
        )
      })}

      {allowClear ? (
        <button
          type="button"
          aria-label="Clear color"
          aria-pressed={!normalizedValue}
          className={cn(
            'flex size-7 items-center justify-center rounded-md border-[0.5px] border-dashed border-black/[0.1] bg-background text-[10px] text-muted-foreground transition-colors hover:bg-muted/40 dark:border-white/[0.14]',
            !normalizedValue &&
              'ring-2 ring-ring ring-offset-2 ring-offset-background',
          )}
          onClick={() => onChange('')}
        >
          ∅
        </button>
      ) : null}
    </div>
  )
}