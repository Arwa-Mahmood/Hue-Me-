// The user's selfie, kept on THIS device so Analyse, Try on and every "Try on" button use it
// without asking again (also after a reload or on a later visit). It is stored in the browser's
// own storage (IndexedDB), never on our server, and removed on log out or "Forget my photo".
const DB_NAME = "hueme";
const STORE = "selfie";
const KEY = "current";

let memory: File | null = null; // fast copy for the current page

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = job(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

// Already loaded on this page (instant), or null
export const getSelfie = () => memory;

// From this device's storage; null if there is none or storage isn't available
export async function loadSelfie(): Promise<File | null> {
  if (memory) return memory;
  try {
    const saved = await run<File | undefined>("readonly", (s) => s.get(KEY));
    memory = saved instanceof Blob ? saved : null;
  } catch {
    memory = null;
  }
  return memory;
}

// Save (or with null, forget) the selfie on this device
export async function setSelfie(file: File | null): Promise<void> {
  memory = file;
  try {
    if (file) await run("readwrite", (s) => s.put(file, KEY));
    else await run("readwrite", (s) => s.delete(KEY));
  } catch {
    /* private browsing etc.: it still works for this page */
  }
}
