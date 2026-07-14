/**
 * IndexedDB store for SelfOS demo mode.
 * Falls back to an in-memory Map when IndexedDB is unavailable (SSR / tests).
 */

export const DEMO_DB_NAME = 'selfos-demo'
export const DEMO_DB_VERSION = 1
/** Bump when seed.ts content changes so IndexedDB reseeds automatically. */
export const DEMO_SEED_VERSION = 10

export type DemoStoredRecord = {
  /** `${sectionId}:${id}` */
  key: string
  sectionId: string
  id: string
  data: Record<string, unknown>
}

type MetaRow = {
  key: string
  value: unknown
}

const memory = {
  records: new Map<string, DemoStoredRecord>(),
  meta: new Map<string, unknown>(),
}

function recordKey(sectionId: string, id: string): string {
  return `${sectionId}:${id}`
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DEMO_DB_NAME, DEMO_DB_VERSION)
    req.onerror = () => reject(req.error ?? new Error('IDB open failed'))
    req.onsuccess = () => resolve(req.result)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('records')) {
        const store = db.createObjectStore('records', { keyPath: 'key' })
        store.createIndex('sectionId', 'sectionId', { unique: false })
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
    }
  })
}

async function withStore<T>(
  storeName: 'records' | 'meta',
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    const store = tx.objectStore(storeName)
    let req: IDBRequest<T> | void
    try {
      req = fn(store)
    } catch (error) {
      reject(error)
      return
    }
    tx.oncomplete = () => {
      if (req) {
        resolve(req.result)
      } else {
        resolve(undefined)
      }
    }
    tx.onerror = () => reject(tx.error ?? new Error('IDB transaction failed'))
    if (req) {
      req.onerror = () => reject(req!.error ?? new Error('IDB request failed'))
    }
  })
}

export async function idbAvailable(): Promise<boolean> {
  return typeof indexedDB !== 'undefined'
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  try {
    if (!(await idbAvailable())) {
      return memory.meta.get(key) as T | undefined
    }
    const row = (await withStore('meta', 'readonly', (store) =>
      store.get(key),
    )) as MetaRow | undefined
    return row?.value as T | undefined
  } catch {
    return memory.meta.get(key) as T | undefined
  }
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  try {
    if (!(await idbAvailable())) {
      memory.meta.set(key, value)
      return
    }
    await withStore('meta', 'readwrite', (store) => {
      store.put({ key, value } satisfies MetaRow)
    })
  } catch {
    memory.meta.set(key, value)
  }
}

export async function listSection(
  sectionId: string,
): Promise<Record<string, unknown>[]> {
  try {
    if (!(await idbAvailable())) {
      return [...memory.records.values()]
        .filter((r) => r.sectionId === sectionId)
        .map((r) => r.data)
    }
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('records', 'readonly')
      const index = tx.objectStore('records').index('sectionId')
      const req = index.getAll(sectionId)
      req.onsuccess = () => {
        const rows = (req.result as DemoStoredRecord[]) ?? []
        resolve(rows.map((r) => r.data))
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return [...memory.records.values()]
      .filter((r) => r.sectionId === sectionId)
      .map((r) => r.data)
  }
}

export async function getRecord(
  sectionId: string,
  id: string,
): Promise<Record<string, unknown> | null> {
  const key = recordKey(sectionId, id)
  try {
    if (!(await idbAvailable())) {
      return memory.records.get(key)?.data ?? null
    }
    const row = (await withStore('records', 'readonly', (store) =>
      store.get(key),
    )) as DemoStoredRecord | undefined
    return row?.data ?? null
  } catch {
    return memory.records.get(key)?.data ?? null
  }
}

export async function putRecord(
  sectionId: string,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  const row: DemoStoredRecord = {
    key: recordKey(sectionId, id),
    sectionId,
    id,
    data,
  }
  try {
    if (!(await idbAvailable())) {
      memory.records.set(row.key, row)
      return
    }
    await withStore('records', 'readwrite', (store) => {
      store.put(row)
    })
  } catch {
    memory.records.set(row.key, row)
  }
}

export async function deleteRecord(
  sectionId: string,
  id: string,
): Promise<boolean> {
  const key = recordKey(sectionId, id)
  try {
    if (!(await idbAvailable())) {
      return memory.records.delete(key)
    }
    const existing = await getRecord(sectionId, id)
    if (!existing) return false
    await withStore('records', 'readwrite', (store) => {
      store.delete(key)
    })
    return true
  } catch {
    return memory.records.delete(key)
  }
}

export async function clearAllDemoData(): Promise<void> {
  memory.records.clear()
  memory.meta.clear()
  try {
    if (!(await idbAvailable())) return
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['records', 'meta'], 'readwrite')
      tx.objectStore('records').clear()
      tx.objectStore('meta').clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore
  }
}

/** List every stored record (for search). */
export async function listAllRecords(): Promise<DemoStoredRecord[]> {
  try {
    if (!(await idbAvailable())) {
      return [...memory.records.values()]
    }
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('records', 'readonly')
      const req = tx.objectStore('records').getAll()
      req.onsuccess = () => resolve((req.result as DemoStoredRecord[]) ?? [])
      req.onerror = () => reject(req.error)
    })
  } catch {
    return [...memory.records.values()]
  }
}
