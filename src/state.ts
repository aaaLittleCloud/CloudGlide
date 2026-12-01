/**
 * Plugin state: a single JSON record in the host's keyed store.
 * Falls back to memory-only when the store is unavailable so the plugin still
 * behaves predictably instead of throwing on startup.
 */

export type PersistedState = {
  date: string;
  counters: { browse: number; write: number };
  pending: number;
  lastPicks: string[];
  next: { kind: "browse" | "write"; atMs: number; label: string } | null;
};

export function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function emptyState(nowMs: number): PersistedState {
  return { date: localDate(nowMs), counters: { browse: 0, write: 0 }, pending: 0, lastPicks: [], next: null };
}

/** Reset the daily counters when the local date changes. */
export function rollOver(state: PersistedState, nowMs: number): PersistedState {
  const today = localDate(nowMs);
  if (state.date === today) return state;
  return { ...state, date: today, counters: { browse: 0, write: 0 } };
}

type KeyedStore = {
  lookup(key: string): Promise<unknown>;
  register(key: string, value: unknown): Promise<unknown>;
};

const KEY = "state";

export type StateHandle = {
  get(): PersistedState;
  set(next: PersistedState): PersistedState;
  update(fn: (current: PersistedState) => PersistedState): PersistedState;
  flush(): Promise<void>;
  /** True when a durable host keyed store is attached; false means memory-only. */
  persistent: boolean;
};

/**
 * Open the durable record. `open()` receives the plugin API so it can use
 * `api.runtime.state`; any failure degrades to an in-memory record.
 */
export function createState(nowMs: number, opener?: () => KeyedStore | undefined): StateHandle {
  let current = emptyState(nowMs);
  let store: KeyedStore | undefined;
  try {
    store = opener?.();
  } catch {
    store = undefined; // memory-only mode
  }

  return {
    get: () => current,
    persistent: Boolean(store),
    set(next) {
      current = next;
      return current;
    },
    update(fn) {
      current = fn(current);
      return current;
    },
    async flush() {
      if (!store) return;
      try {
        await store.register(KEY, current);
      } catch {
        // Persistence is best-effort; the schedule still runs from memory.
      }
    },
  };
}

/** Load a previously saved record, tolerating a missing or corrupt value. */
export async function hydrate(handle: StateHandle, store: KeyedStore | undefined, nowMs: number): Promise<StateHandle> {
  if (!store) return handle;
  try {
    const saved = await store.lookup(KEY);
    if (saved && typeof saved === "object") {
      const value = saved as PersistedState;
      if (typeof value.date === "string") {
        handle.set(rollOver({ ...emptyState(nowMs), ...value }, nowMs));
      }
    }
  } catch {
    // Ignore and keep the empty state.
  }
  return handle;
}

/** Build the keyed store handle if the host exposes one. */
export function openKeyedStore(api: unknown): KeyedStore | undefined {
  try {
    const runtime = (api as { runtime?: { state?: { openKeyedStoreV2?: (options: unknown) => KeyedStore } } }).runtime;
    const stateApi = runtime?.state;
    const open = stateApi?.openKeyedStoreV2;
    if (!stateApi || typeof open !== "function") return undefined;
    return open.call(stateApi, { namespace: "cloud-glide", maxEntries: 10 });
  } catch {
    return undefined;
  }
}
