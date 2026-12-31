// The user's own songs: the files stay in this browser (IndexedDB), OverZone never gets them.
export type Song = { id: string; name: string; blob: Blob };
const DB = "zxfps.music", STORE = "songs";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
// done when the whole change is on the disk: a full disk can still fail after the request itself went through
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise((res, rej) => {
      const tx = db.transaction(STORE, mode), q = fn(tx.objectStore(STORE));
      tx.oncomplete = () => res(q.result);
      tx.onerror = tx.onabort = () => rej(tx.error ?? q.error);
    });
  } finally { db.close(); }
}
export const readSongs = () => run<Song[]>("readonly", (s) => s.getAll());
export const putSong = (song: Song) => run("readwrite", (s) => s.put(song));
export const dropSong = (id: string) => run("readwrite", (s) => s.delete(id));
export const clearSongs = () => run("readwrite", (s) => s.clear()); // the account is being deleted
