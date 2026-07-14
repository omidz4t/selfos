import {
  PERSON_ICON_OPTIONS,
  personEmoji,
  personIconSlug,
} from '@/lib/person-visual'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

type PersonIconPickerProps = {
  iconValue: string
  emojiValue: string
  onIconChange: (value: string) => void
  onEmojiChange: (value: string) => void
  className?: string
}

export function PersonIconPicker({
  iconValue,
  emojiValue,
  onIconChange,
  onEmojiChange,
  className,
}: PersonIconPickerProps) {
  const previewRecord = {
    emoji: emojiValue,
    icon: iconValue,
    full_name: 'Preview',
  }
  const PreviewIcon =
    PERSON_ICON_OPTIONS.find((option) => option.value === personIconSlug(previewRecord))
      ?.Icon ?? PERSON_ICON_OPTIONS[0].Icon
  const previewEmoji = personEmoji(previewRecord)

  return (
    <div className={cn('grid gap-3', className)}>
      <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card shadow-xs">
          {previewEmoji ? (
            <span className="text-xl leading-none">{previewEmoji}</span>
          ) : (
            <PreviewIcon className="size-5 text-muted-foreground" stroke={1.75} />
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Emoji overrides icon on cards when set.
        </p>
      </div>

      <div className="grid gap-2">
        <label htmlFor="person-emoji" className="text-xs font-medium text-muted-foreground">
          Emoji
        </label>
        <Input
          id="person-emoji"
          value={emojiValue}
          onChange={(event) => onEmojiChange(event.target.value)}
          placeholder="e.g. 👤"
          maxLength={8}
        />
      </div>

      <div className="grid gap-2">
        <label htmlFor="person-icon" className="text-xs font-medium text-muted-foreground">
          Icon
        </label>
        <Select
          value={iconValue || undefined}
          onValueChange={onIconChange}
          disabled={Boolean(previewEmoji)}
        >
          <SelectTrigger id="person-icon">
            <SelectValue placeholder="Default user icon" />
          </SelectTrigger>
          <SelectContent position="popper" className="z-[100]">
            {PERSON_ICON_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                <span className="flex items-center gap-2">
                  <option.Icon className="size-4" stroke={1.75} />
                  {option.label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}