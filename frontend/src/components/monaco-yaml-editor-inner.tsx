import * as React from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import { useTheme } from 'next-themes'

import { ensureLocalMonaco } from '@/lib/monaco-setup'
import { cn } from '@/lib/utils'

// Browser-only module: configure local Monaco before the Editor mounts.
ensureLocalMonaco()

export type MonacoYamlEditorProps = {
  value: string
  onChange: (value: string) => void
  readOnly?: boolean
  className?: string
  height?: string | number
  placeholder?: string
  /** Remount/layout when parent dialog opens. */
  active?: boolean
  /** Ctrl/Cmd+S inside the editor (Monaco intercepts this key otherwise). */
  onSaveShortcut?: () => void
}

export function MonacoYamlEditorInner({
  value,
  onChange,
  readOnly = false,
  className,
  height = '28rem',
  placeholder,
  active = true,
  onSaveShortcut,
}: MonacoYamlEditorProps) {
  const { resolvedTheme } = useTheme()
  const editorRef = React.useRef<Parameters<OnMount>[0] | null>(null)
  const onSaveShortcutRef = React.useRef(onSaveShortcut)
  const theme = resolvedTheme === 'dark' ? 'vs-dark' : 'light'
  const showPlaceholder = !value && Boolean(placeholder) && !readOnly

  React.useEffect(() => {
    onSaveShortcutRef.current = onSaveShortcut
  }, [onSaveShortcut])

  const handleMount: OnMount = (editor, monacoApi) => {
    editorRef.current = editor
    // Dialog open animation can leave a zero-size editor; re-layout next frames.
    requestAnimationFrame(() => {
      editor.layout()
      requestAnimationFrame(() => editor.layout())
    })

    // Override Monaco's default Ctrl/Cmd+S so the parent can save.
    editor.addCommand(monacoApi.KeyMod.CtrlCmd | monacoApi.KeyCode.KeyS, () => {
      onSaveShortcutRef.current?.()
    })
  }

  React.useEffect(() => {
    if (!active || !editorRef.current) {
      return
    }
    const editor = editorRef.current
    const id = window.setTimeout(() => editor.layout(), 50)
    return () => window.clearTimeout(id)
  }, [active, height])

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-md border border-input bg-background',
        readOnly && 'opacity-80',
        height === '100%' && 'h-full min-h-0',
        className,
      )}
      style={height === '100%' ? undefined : { height }}
    >
      {showPlaceholder ? (
        <div className="pointer-events-none absolute inset-0 z-10 px-4 py-3 font-mono text-xs text-muted-foreground">
          {placeholder}
        </div>
      ) : null}
      <Editor
        height="100%"
        defaultLanguage="yaml"
        language="yaml"
        theme={theme}
        value={value}
        onChange={(next) => onChange(next ?? '')}
        onMount={handleMount}
        loading={
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Loading editor…
          </div>
        }
        options={{
          readOnly,
          minimap: { enabled: false },
          fontSize: 12,
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
          lineNumbers: 'on',
          wordWrap: 'on',
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
          insertSpaces: true,
          renderLineHighlight: 'line',
          padding: { top: 10, bottom: 10 },
          scrollbar: {
            verticalScrollbarSize: 10,
            horizontalScrollbarSize: 10,
          },
          folding: true,
          bracketPairColorization: { enabled: true },
          quickSuggestions: false,
        }}
      />
    </div>
  )
}
