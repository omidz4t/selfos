/**
 * Load Monaco from the local `monaco-editor` package (no CDN).
 * Must only run in the browser — do not import this module from SSR paths.
 */
import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'

import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker'
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker'
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker'
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker'

let configured = false

export function ensureLocalMonaco() {
  if (configured) {
    return
  }
  if (typeof window === 'undefined') {
    return
  }
  configured = true

  // Point workers at Vite-bundled modules instead of jsDelivr/CDN.
  window.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      switch (label) {
        case 'json':
          return new jsonWorker()
        case 'css':
        case 'scss':
        case 'less':
          return new cssWorker()
        case 'html':
        case 'handlebars':
        case 'razor':
          return new htmlWorker()
        case 'typescript':
        case 'javascript':
          return new tsWorker()
        default:
          // YAML and plain text use the editor worker.
          return new editorWorker()
      }
    },
  }

  loader.config({ monaco })
}
