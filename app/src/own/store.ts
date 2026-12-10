/**
 * The chair's committee graph is kept in this browser's IndexedDB so it
 * survives a reload. It is never sent anywhere; "Remove my data" deletes it.
 */
import type { GraphFile } from "../graph/protocol";

const DB_NAME = "fair-reviewer";
const STORE = "committee";
const KEY = "own";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function saveCommittee(file: GraphFile): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(file, KEY));
  } catch {
    /* private browsing or storage full: the committee still works in this tab */
  }
}

export async function loadCommittee(): Promise<GraphFile | null> {
  try {
    return ((await run("readonly", (s) => s.get(KEY))) as GraphFile | undefined) || null;
  } catch {
    return null;
  }
}

export async function clearCommittee(): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(KEY));
  } catch {
    /* nothing stored */
  }
}
