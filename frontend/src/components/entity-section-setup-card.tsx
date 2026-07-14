import type { Icon } from '@tabler/icons-react'
import { IconAlertCircle, IconPlus } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { DomainSetupGap } from '@/lib/domain-setup-gaps'

type EntitySectionSetupCardTone = 'default' | 'cloudflare' | 'registration' | 'ownership'

type EntitySectionSetupCardProps = {
  sectionTitle: string
  icon: Icon
  gaps: DomainSetupGap[]
  onFix: (field: string) => void
  tone?: EntitySectionSetupCardTone
  className?: string
}

const TONE_STYLES: Record<
  EntitySectionSetupCardTone,
  { border: string; gradient: string; iconBorder: string; iconBg: string; accent: string }
> = {
  default: {
    border: 'border-amber-500/25',
    gradient: 'from-amber-500/12 via-amber-500/6',
    iconBorder: 'border-amber-500/20',
    iconBg: 'bg-background/80',
    accent: 'text-amber-600 dark:text-amber-400',
  },
  cloudflare: {
    border: 'border-[#f38020]/25',
    gradient: 'from-[#f38020]/12 via-[#f38020]/6',
    iconBorder: 'border-[#f38020]/20',
    iconBg: 'bg-background/80',
    accent: 'text-[#f38020]',
  },
  registration: {
    border: 'border-sky-500/25',
    gradient: 'from-sky-500/12 via-sky-500/6',
    iconBorder: 'border-sky-500/20',
    iconBg: 'bg-background/80',
    accent: 'text-sky-600 dark:text-sky-400',
  },
  ownership: {
    border: 'border-violet-500/25',
    gradient: 'from-violet-500/12 via-violet-500/6',
    iconBorder: 'border-violet-500/20',
    iconBg: 'bg-background/80',
    accent: 'text-violet-600 dark:text-violet-400',
  },
}

export function EntitySectionSetupCard({
  sectionTitle,
  icon: Icon,
  gaps,
  onFix,
  tone = 'default',
  className,
}: EntitySectionSetupCardProps) {
  if (gaps.length === 0) {
    return null
  }

  const styles = TONE_STYLES[tone]
  const primaryGap = gaps[0]

  return (
    <div
      className={cn(
        'w-full rounded-xl border bg-gradient-to-r to-background px-4 py-4 shadow-xs sm:px-5',
        styles.border,
        styles.gradient,
        className,
      )}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg border',
              styles.iconBorder,
              styles.iconBg,
              styles.accent,
            )}
          >
            <Icon className="size-5" stroke={1.75} />
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-semibold text-foreground">
              {sectionTitle} setup
            </p>
            <div className="space-y-2">
              {gaps.map((gap) => (
                <div key={gap.field} className="flex items-start gap-2 text-sm">
                  <IconAlertCircle
                    className={cn('mt-0.5 size-4 shrink-0', styles.accent)}
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{gap.title}</p>
                    <p className="leading-relaxed text-muted-foreground">
                      {gap.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 self-start lg:min-w-[11rem]">
          {gaps.length === 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => onFix(primaryGap.field)}
            >
              <IconPlus className="size-4" />
              {primaryGap.actionLabel}
            </Button>
          ) : (
            gaps.map((gap) => (
              <Button
                key={gap.field}
                type="button"
                variant="outline"
                size="sm"
                className="justify-start gap-1.5"
                onClick={() => onFix(gap.field)}
              >
                <IconPlus className="size-4 shrink-0" />
                {gap.actionLabel}
              </Button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}