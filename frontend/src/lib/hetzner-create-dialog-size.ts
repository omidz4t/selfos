export type HetznerCreateFormStepId =
  | 'account'
  | 'region'
  | 'os'
  | 'plan'
  | 'details'
  | 'security'
  | 'review'

const dialogShell =
  'flex min-h-0 flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]'

export function hetznerCreateDialogClassName(
  stepId: HetznerCreateFormStepId | undefined,
): string {
  if (stepId === 'plan') {
    return `${dialogShell} max-h-[min(92vh,56em)] sm:max-w-[min(96vw,72em)]`
  }

  return `${dialogShell} max-h-[min(90vh,40em)] sm:max-w-[28em]`
}