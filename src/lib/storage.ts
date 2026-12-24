// Saves events in IndexedDB and keeps open tabs in step.
// If IndexedDB is blocked (some private windows), the app keeps working in
// memory and says so.

import { isDayKey } from './dates';
import { CalEvent, COLORS, isValidTime } from './events';

const DB_NAME = 'hourline';
const STORE = 'kv';
const KEY = 'state';
const VERSION = 1;

export type LoadStatus = 'ok' | 'fresh' | 'reset' | 'unavailable';

interface Saved {
  version: number;
  events: CalEvent[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('no IndexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => (connection = null);
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      connection = db;
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

// One connection stays open. A save can then hand its data to the browser at
// once, before the page has any chance to reload or close.
let connection: IDBDatabase | null = null;
let opening: Promise<IDBDatabase> | null = null;

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const go = (tx: IDBTransaction) =>
    new Promise<T>((resolve, reject) => {
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
      if (mode === 'readwrite') tx.commit?.();
    });
  if (connection) {
    try {
      return go(connection.transaction(STORE, mode));
    } catch {
      connection = null; // closed behind our back: open it again
    }
  }
  opening ??= openDb().finally(() => (opening = null));
  return opening.then((db) => go(db.transaction(STORE, mode)));
}

export function isEvent(x: unknown): x is CalEvent {
  const e = x as CalEvent;
  return (
    !!e &&
    typeof e.id === 'string' &&
    typeof e.title === 'string' &&
    isDayKey(e.day) &&
    isValidTime(e.start, e.end) &&
    (COLORS as readonly string[]).includes(e.color) &&
    (e.seriesId === undefined || (typeof e.seriesId === 'string' && isDayKey(e.originalDay))) &&
    (e.repeat === undefined ||
      (['daily', 'weekdays', 'weekly'].includes(e.repeat?.freq) &&
        Array.isArray(e.repeat.skip) &&
        e.repeat.skip.every(isDayKey) &&
        (e.repeat.until === undefined || isDayKey(e.repeat.until))))
  );
}

export async function load(): Promise<{ events: CalEvent[] | null; status: LoadStatus }> {
  let raw: unknown;
  try {
    raw = await run('readonly', (s) => s.get(KEY));
  } catch {
    return { events: null, status: 'unavailable' };
  }
  if (raw === undefined) return { events: null, status: 'fresh' };
  const saved = raw as Saved;
  if (saved?.version === VERSION && Array.isArray(saved.events) && saved.events.every(isEvent))
    return { events: saved.events, status: 'ok' };
  // Unreadable or from an unknown version: keep a copy, start again.
  try {
    await run('readwrite', (s) => s.put(raw, `backup-${Date.now()}`));
  } catch {
    /* nothing more we can do */
  }
  return { events: null, status: 'reset' };
}

/** The browser runs writes in the order they were made, so an older list can
 *  never land last. */
export async function save(events: CalEvent[]): Promise<void> {
  const value: Saved = { version: VERSION, events };
  await run('readwrite', (s) => s.put(value, KEY));
}

const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('hourline') : null;

export function announce(events: CalEvent[]): void {
  channel?.postMessage(events);
}

export function onRemoteChange(fn: (events: CalEvent[]) => void): () => void {
  if (!channel) return () => {};
  const handler = (e: MessageEvent) => {
    if (Array.isArray(e.data) && e.data.every(isEvent)) fn(e.data);
  };
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}
