// Archivio locale (IndexedDB): eventi e documenti originali.
const apri = new Promise((ok, ko) => {
  const r = indexedDB.open('circolari', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('eventi', { keyPath: 'id' });
    r.result.createObjectStore('documenti', { keyPath: 'id' });
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => ko(r.error);
});

async function op(store, modo, fn) {
  const db = await apri;
  return new Promise((ok, ko) => {
    const t = db.transaction(store, modo);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r.result);
    t.onabort = t.onerror = () => ko(t.error);
  });
}
export const tutti = s => op(s, 'readonly', o => o.getAll());
export const salva = (s, v) => op(s, 'readwrite', o => o.put(v));
export const elimina = (s, id) => op(s, 'readwrite', o => o.delete(id));
