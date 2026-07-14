import * as React from 'react'

import type { FitAddon } from '@xterm/addon-fit'
import type { Terminal } from '@xterm/xterm'

import { SshTerminalContextMenu } from '@/components/ssh-terminal-context-menu'
import { useSshSessionsActions } from '@/hooks/use-ssh-sessions'
import { bindXtermClipboard } from '@/lib/xterm-clipboard'
import { isXtermInternalQuery } from '@/lib/xterm-input'

type SshTerminalViewProps = {
  sessionId: string
  active: boolean
}

/**
 * xterm host. Intentionally does **not** subscribe to the session list context
 * — only stable actions — so keypresses / status polls cannot re-render this
 * tree. PTY I/O is entirely outside React (WebSocket → xterm.write).
 */
function SshTerminalViewInner({ sessionId, active }: SshTerminalViewProps) {
  // Actions context is stable across session-list updates.
  const { ensureConnection } = useSshSessionsActions()
  const ensureConnectionRef = React.useRef(ensureConnection)
  ensureConnectionRef.current = ensureConnection

  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const terminalRef = React.useRef<Terminal | null>(null)
  const fitAddonRef = React.useRef<FitAddon | null>(null)
  const activeRef = React.useRef(active)
  const lastSizeRef = React.useRef<{ cols: number; rows: number } | null>(null)

  activeRef.current = active

  React.useEffect(() => {
    const container = containerRef.current
    const connection = ensureConnectionRef.current(sessionId)
    if (!container || !connection) {
      return
    }

    let disposed = false
    let dataDisposable: { dispose: () => void } | undefined
    let resizeDisposable: { dispose: () => void } | undefined
    let unbindClipboard: (() => void) | undefined
    let resizeObserver: ResizeObserver | undefined
    let unsubscribeOutput: (() => void) | undefined
    let unsubscribeReset: (() => void) | undefined
    let terminal: Terminal | null = null
    let fitAddon: FitAddon | null = null
    let resizeRaf = 0
    let pendingWrite = ''
    let writeRaf = 0

    const cleanup = () => {
      disposed = true
      if (resizeRaf) {
        window.cancelAnimationFrame(resizeRaf)
      }
      if (writeRaf) {
        window.cancelAnimationFrame(writeRaf)
      }
      if (pendingWrite && terminal) {
        terminal.write(pendingWrite)
        pendingWrite = ''
      }
      unsubscribeOutput?.()
      unsubscribeReset?.()
      dataDisposable?.dispose()
      resizeDisposable?.dispose()
      unbindClipboard?.()
      resizeObserver?.disconnect()
      terminal?.dispose()
      terminalRef.current = null
      fitAddonRef.current = null
      lastSizeRef.current = null
    }

    const flushWrite = () => {
      writeRaf = 0
      if (!pendingWrite || !terminal) {
        return
      }
      const chunk = pendingWrite
      pendingWrite = ''
      terminal.write(chunk)
    }

    const queueWrite = (chunk: string) => {
      if (!chunk) {
        return
      }
      // Interactive echo: write immediately when idle so keystrokes stay snappy.
      if (!pendingWrite && !writeRaf) {
        terminal?.write(chunk)
        return
      }
      pendingWrite += chunk
      if (!writeRaf) {
        writeRaf = window.requestAnimationFrame(flushWrite)
      }
    }

    const syncTerminalSize = (force = false) => {
      if (!fitAddon || !terminal) {
        return
      }
      fitAddon.fit()
      const cols = terminal.cols
      const rows = terminal.rows
      const last = lastSizeRef.current
      if (!force && last && last.cols === cols && last.rows === rows) {
        return
      }
      lastSizeRef.current = { cols, rows }
      connection.sendResize(cols, rows)
    }

    const scheduleFit = () => {
      if (!activeRef.current) {
        return
      }
      if (resizeRaf) {
        window.cancelAnimationFrame(resizeRaf)
      }
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = 0
          syncTerminalSize()
        })
      })
    }

    void (async () => {
      const [{ Terminal: XTerm }, { FitAddon: Fit }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
        import('@xterm/xterm/css/xterm.css'),
      ])

      if (disposed) {
        return
      }

      terminal = new XTerm({
        cursorBlink: true,
        smoothScrollDuration: 0,
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 13,
        theme: {
          background: '#111111',
          foreground: '#f4f4f5',
          cursor: '#f4f4f5',
        },
        scrollback: 5000,
        allowTransparency: false,
        // Disable xterm's built-in paste path when we attach our own clipboard
        // binder — prevents double-injection with custom Ctrl/Cmd+V handling.
        // (We still call terminal.paste() ourselves from a single guarded path.)
        rightClickSelectsWord: true,
      })
      fitAddon = new Fit()
      terminal.loadAddon(fitAddon)
      terminal.open(container)

      // If React Strict Mode (or a fast remount) disposed us during import,
      // tear down this terminal immediately so we never leave a second host.
      if (disposed) {
        terminal.dispose()
        terminal = null
        fitAddon = null
        return
      }

      syncTerminalSize(true)

      terminalRef.current = terminal
      fitAddonRef.current = fitAddon

      resizeDisposable = terminal.onResize(({ cols, rows }) => {
        const last = lastSizeRef.current
        if (last && last.cols === cols && last.rows === rows) {
          return
        }
        lastSizeRef.current = { cols, rows }
        connection.sendResize(cols, rows)
      })

      // Output path: WebSocket → xterm only. Never touches React state.
      unsubscribeOutput = connection.subscribeOutput((chunk) => {
        queueWrite(chunk)
      })

      unsubscribeReset = connection.subscribeReset(() => {
        pendingWrite = ''
        if (writeRaf) {
          window.cancelAnimationFrame(writeRaf)
          writeRaf = 0
        }
        terminal?.clear()
      })

      // Input path: xterm → WebSocket only. Never touches React state.
      dataDisposable = terminal.onData((data) => {
        if (isXtermInternalQuery(data)) {
          return
        }
        connection.sendStdin(data)
      })

      // Clipboard: inject paste **only** through sendStdin (not terminal.paste
      // + onData, and not xterm's built-in dual paste listeners). Remote PTY
      // echo is the only thing written to the screen for paste content.
      unbindClipboard = bindXtermClipboard(terminal, (text) => {
        let payload = text
        try {
          if (terminal?.modes?.bracketedPasteMode) {
            payload = `\x1b[200~${text}\x1b[201~`
          }
        } catch {
          // modes may be unavailable depending on xterm options
        }
        connection.sendStdin(payload)
      })

      if (activeRef.current) {
        scheduleFit()
        terminal.focus()
      }

      const transcript = connection.getTranscript()
      if (transcript) {
        terminal.write(transcript)
      }

      resizeObserver = new ResizeObserver(() => {
        scheduleFit()
      })
      resizeObserver.observe(container)
    })().catch(() => {
      // Connection status is surfaced via session state in the page chrome.
    })

    return cleanup
  }, [sessionId])

  React.useEffect(() => {
    if (!active) {
      return
    }

    const terminal = terminalRef.current
    const fitAddon = fitAddonRef.current
    if (!fitAddon && !terminal) {
      return
    }

    const connection = ensureConnectionRef.current(sessionId)

    const frame = window.requestAnimationFrame(() => {
      fitAddon?.fit()
      const activeTerminal = terminalRef.current
      if (activeTerminal && connection) {
        const cols = activeTerminal.cols
        const rows = activeTerminal.rows
        lastSizeRef.current = { cols, rows }
        connection.sendResize(cols, rows)
      }
      window.requestAnimationFrame(() => {
        terminalRef.current?.focus()
      })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [active, sessionId])

  return (
    <SshTerminalContextMenu>
      <div
        ref={containerRef}
        className="h-full min-h-0 w-full overflow-hidden bg-[#111111] contain-strict"
      />
    </SshTerminalContextMenu>
  )
}

export const SshTerminalView = React.memo(
  SshTerminalViewInner,
  (prev, next) =>
    prev.sessionId === next.sessionId && prev.active === next.active,
)
