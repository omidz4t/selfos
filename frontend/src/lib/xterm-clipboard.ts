import type { Terminal } from '@xterm/xterm'

async function copyTerminalSelection(terminal: Terminal): Promise<boolean> {
  const selection = terminal.getSelection()
  if (!selection) {
    return false
  }

  try {
    await navigator.clipboard.writeText(selection)
    return true
  } catch {
    return false
  }
}

/**
 * Normalize newlines the same way xterm does before sending to the PTY.
 * (xterm's `prepareTextForTerminal` converts \n → \r.)
 */
function prepareTextForTerminal(text: string): string {
  return text.replace(/\r?\n/g, '\r')
}

/**
 * Bind copy/paste to an xterm instance without double-pasting.
 *
 * Root cause of double paste:
 * - Custom Ctrl/Cmd+V used `clipboard.readText()` (async) AND the browser
 *   still fired a `paste` event (or xterm's own paste listeners on both
 *   `element` and `textarea` ran). Two injects → text appears twice.
 *
 * Fix: **one** paste path — the DOM `paste` event only. Keyboard shortcuts
 * are left alone so the browser emits a single paste event. We capture it
 * before xterm's handlers and stopImmediatePropagation.
 */
export function bindXtermClipboard(
  terminal: Terminal,
  /**
   * Optional override for sending paste to the PTY. Defaults to
   * `terminal.paste()` which fires a single `onData` with the text.
   */
  onPasteText?: (text: string) => void,
): () => void {
  let lastPasteKey = ''
  let lastPasteAt = 0

  const injectPaste = (text: string) => {
    if (!text) {
      return
    }
    // Dedupe identical paste within a short window (covers any remaining
    // dual-listener races without blocking intentional re-paste).
    const now = performance.now()
    if (text === lastPasteKey && now - lastPasteAt < 80) {
      return
    }
    lastPasteKey = text
    lastPasteAt = now

    const prepared = prepareTextForTerminal(text)
    if (onPasteText) {
      onPasteText(prepared)
    } else {
      terminal.paste(text)
    }
  }

  terminal.attachCustomKeyEventHandler((event) => {
    if (event.type !== 'keydown') {
      return true
    }

    const mod = event.ctrlKey || event.metaKey
    const key = event.key

    if (
      (mod && event.shiftKey && key.toLowerCase() === 'c') ||
      (event.ctrlKey && key === 'Insert' && !event.shiftKey)
    ) {
      event.preventDefault()
      void copyTerminalSelection(terminal)
      return false
    }

    if (
      mod &&
      !event.shiftKey &&
      key.toLowerCase() === 'c' &&
      terminal.hasSelection()
    ) {
      event.preventDefault()
      void copyTerminalSelection(terminal)
      return false
    }

    // Do NOT handle Ctrl/Cmd+V / Shift+Insert here.
    // Let the browser emit a single `paste` event; our paste listener
    // is the only consumer (xterm's listeners are blocked below).
    return true
  })

  const onCopy = (event: ClipboardEvent) => {
    const selection = terminal.getSelection()
    if (!selection) {
      return
    }

    event.clipboardData?.setData('text/plain', selection)
    event.preventDefault()
  }

  const onPaste = (event: ClipboardEvent) => {
    // Kill the event so xterm's paste handlers on element+textarea never run.
    event.preventDefault()
    event.stopImmediatePropagation()
    const text = event.clipboardData?.getData('text/plain') ?? ''
    injectPaste(text)
  }

  const element = terminal.element
  // xterm attaches paste to BOTH element and textarea — intercept both in
  // capture phase so neither of xterm's handlers sees the event.
  const textarea = terminal.textarea

  element?.addEventListener('copy', onCopy)
  element?.addEventListener('paste', onPaste, true)
  textarea?.addEventListener('paste', onPaste, true)

  return () => {
    element?.removeEventListener('copy', onCopy)
    element?.removeEventListener('paste', onPaste, true)
    textarea?.removeEventListener('paste', onPaste, true)
    terminal.attachCustomKeyEventHandler(() => true)
  }
}
