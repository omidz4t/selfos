import * as React from 'react'

import { ClientOnly } from '@/components/client-only'
import type { MonacoYamlEditorProps } from '@/components/monaco-yaml-editor-inner'
import { cn } from '@/lib/utils'

// Keep monaco-editor out of the SSR graph — load only after mount in the browser.
const MonacoYamlEditorInner = React.lazy(() =>
  import('@/components/monaco-yaml-editor-inner').then((mod) => ({
    default: mod.MonacoYamlEditorInner,
  })),
)

function EditorFallback({
  height,
  className,
  message = 'Loading editor…',
}: {
  height?: string | number
  className?: string
  message?: string
}) {
  const fill = height === '100%'
  return (
    <div
      className={cn(
        'flex items-center justify-center overflow-hidden rounded-md border border-input bg-background text-xs text-muted-foreground',
        fill && 'h-full min-h-0',
        className,
      )}
      style={fill ? undefined : { height: height ?? '28rem' }}
    >
      {message}
    </div>
  )
}

export type { MonacoYamlEditorProps }

export function MonacoYamlEditor(props: MonacoYamlEditorProps) {
  return (
    <ClientOnly
      fallback={
        <EditorFallback height={props.height} className={props.className} />
      }
    >
      <React.Suspense
        fallback={
          <EditorFallback height={props.height} className={props.className} />
        }
      >
        <MonacoYamlEditorInner {...props} />
      </React.Suspense>
    </ClientOnly>
  )
}
