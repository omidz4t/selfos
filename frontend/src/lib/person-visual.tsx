import type { ComponentType } from 'react'
import { cn } from '@/lib/utils'
import { blobDownloadUrl } from '@/lib/blob-upload-api'
import {
  IconBriefcase,
  IconCode,
  IconCrown,
  IconHeart,
  IconMoodSmile,
  IconRobot,
  IconSchool,
  IconStethoscope,
  IconStar,
  IconTool,
  IconUser,
  IconUserCircle,
  type IconProps,
} from '@tabler/icons-react'

export type PersonIconSlug =
  | 'user'
  | 'user-circle'
  | 'briefcase'
  | 'code'
  | 'heart'
  | 'star'
  | 'crown'
  | 'robot'
  | 'mood-smile'
  | 'school'
  | 'stethoscope'
  | 'tool'

type TablerIcon = ComponentType<IconProps>

export const PERSON_ICON_OPTIONS: {
  value: PersonIconSlug
  label: string
  Icon: TablerIcon
}[] = [
  { value: 'user', label: 'User', Icon: IconUser },
  { value: 'user-circle', label: 'User circle', Icon: IconUserCircle },
  { value: 'briefcase', label: 'Briefcase', Icon: IconBriefcase },
  { value: 'code', label: 'Developer', Icon: IconCode },
  { value: 'heart', label: 'Heart', Icon: IconHeart },
  { value: 'star', label: 'Star', Icon: IconStar },
  { value: 'crown', label: 'Crown', Icon: IconCrown },
  { value: 'robot', label: 'Robot', Icon: IconRobot },
  { value: 'mood-smile', label: 'Smile', Icon: IconMoodSmile },
  { value: 'school', label: 'School', Icon: IconSchool },
  { value: 'stethoscope', label: 'Medical', Icon: IconStethoscope },
  { value: 'tool', label: 'Tool', Icon: IconTool },
]

const PERSON_ICONS: Record<PersonIconSlug, TablerIcon> = Object.fromEntries(
  PERSON_ICON_OPTIONS.map((option) => [option.value, option.Icon]),
) as Record<PersonIconSlug, TablerIcon>

export function personEmoji(record: Record<string, unknown>): string | null {
  const value = String(record.emoji ?? '').trim()
  return value || null
}

export function personIconSlug(
  record: Record<string, unknown>,
): PersonIconSlug | null {
  const value = String(record.icon ?? '').trim()
  if (!value) {
    return null
  }
  return value in PERSON_ICONS ? (value as PersonIconSlug) : null
}

export function personIconForRecord(
  record: Record<string, unknown>,
): TablerIcon {
  return PERSON_ICONS[personIconSlug(record) ?? 'user'] ?? IconUser
}

/** Profile photo blob id when set. */
export function personPhotoBlobId(
  record: Record<string, unknown>,
): string | null {
  const value = String(record.photo_blob_id ?? '').trim()
  return value || null
}

export function personPhotoUrl(
  record: Record<string, unknown>,
): string | null {
  const blobId = personPhotoBlobId(record)
  return blobId ? blobDownloadUrl(blobId) : null
}

export function personName(record: Record<string, unknown>): string {
  const name = String(record.full_name ?? '').trim()
  return name || 'Unknown person'
}

export function personDisplayName(record: Record<string, unknown>): string {
  const emoji = personEmoji(record)
  const name = personName(record)
  return emoji ? `${emoji} ${name}` : name
}

type PersonWatermarkProps = {
  record: Record<string, unknown>
  className?: string
  emojiClassName?: string
  iconClassName?: string
}

export function PersonWatermark({
  record,
  className: _className,
  emojiClassName = 'pointer-events-none absolute -right-2 -bottom-3 text-[7.5rem] leading-none opacity-[0.16] transition-opacity group-hover:opacity-[0.22]',
  iconClassName = 'pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
}: PersonWatermarkProps) {
  const photoUrl = personPhotoUrl(record)
  if (photoUrl) {
    return (
      <img
        aria-hidden
        src={photoUrl}
        alt=""
        className="pointer-events-none absolute -right-4 -bottom-6 size-40 rounded-full object-cover opacity-[0.22] transition-opacity group-hover:opacity-[0.3]"
      />
    )
  }

  const emoji = personEmoji(record)
  if (emoji) {
    return (
      <span aria-hidden className={emojiClassName}>
        {emoji}
      </span>
    )
  }

  const Icon = personIconForRecord(record)
  return <Icon aria-hidden className={iconClassName} stroke={1} />
}

type PersonAvatarProps = {
  record: Record<string, unknown>
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const PERSON_AVATAR_ICON_CLASS = {
  sm: 'size-3.5',
  md: 'size-5',
  lg: 'size-8',
} as const

const PERSON_AVATAR_EMOJI_CLASS = {
  sm: 'text-lg leading-none',
  md: 'text-xl leading-none',
  lg: 'text-3xl leading-none',
} as const

const PERSON_AVATAR_PHOTO_CLASS = {
  sm: 'size-6',
  md: 'size-9',
  lg: 'size-14',
} as const

export function PersonAvatar({
  record,
  className,
  size = 'sm',
}: PersonAvatarProps) {
  const photoUrl = personPhotoUrl(record)
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt=""
        className={cn(
          'shrink-0 rounded-full object-cover ring-1 ring-border/60',
          PERSON_AVATAR_PHOTO_CLASS[size],
          className,
        )}
      />
    )
  }

  const emoji = personEmoji(record)
  if (emoji) {
    return (
      <span
        aria-hidden
        className={cn(PERSON_AVATAR_EMOJI_CLASS[size], className)}
      >
        {emoji}
      </span>
    )
  }

  const Icon = personIconForRecord(record)
  return (
    <Icon
      className={cn(PERSON_AVATAR_ICON_CLASS[size], className)}
      stroke={1.75}
    />
  )
}