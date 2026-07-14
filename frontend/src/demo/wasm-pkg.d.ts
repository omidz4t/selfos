/** Ambient types for wasm-bindgen output (generated into ./wasm-pkg/). */

declare module './wasm-pkg/selfos_demo_core.js' {
  export default function init(module_or_path?: unknown): Promise<unknown>
  export function handle_request(
    method: string,
    path: string,
    body?: string | null,
  ): string
  export function reset_and_seed(): void
  export function is_ready(): boolean
  export function initSync(module: unknown): unknown
}

declare module './wasm-pkg/selfos_demo_core_bg.wasm?url' {
  const url: string
  export default url
}

declare module '@/demo/wasm-pkg/selfos_demo_core.js' {
  export default function init(module_or_path?: unknown): Promise<unknown>
  export function handle_request(
    method: string,
    path: string,
    body?: string | null,
  ): string
  export function reset_and_seed(): void
  export function is_ready(): boolean
}
