// Küçük IndexedDB katmanı: ayarlar/taslak (kv), geçmiş, paylaşım hedefi (shared)
const DB_NAME = 'firsat-studyo';
const DB_VER = 1;
let dbp = null;

function open() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('history')) db.createObjectStore('history', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('shared')) db.createObjectStore('shared');
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('Veritabanı başka bir sekmede kilitli.'));
    });
  }
  return dbp;
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });

export async function kvGet(key) {
  const db = await open();
  return req(db.transaction('kv').objectStore('kv').get(key));
}
export async function kvSet(key, val) {
  const db = await open();
  const t = db.transaction('kv', 'readwrite');
  t.objectStore('kv').put(val, key);
  return done(t);
}
export async function histPut(item) {
  const db = await open();
  const t = db.transaction('history', 'readwrite');
  t.objectStore('history').put(item);
  return done(t);
}
export async function histAll() {
  const db = await open();
  const all = await req(db.transaction('history').objectStore('history').getAll());
  return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}
export async function histDel(id) {
  const db = await open();
  const t = db.transaction('history', 'readwrite');
  t.objectStore('history').delete(id);
  return done(t);
}
export async function histPrune(max = 60) {
  const all = await histAll();
  for (const it of all.slice(max)) await histDel(it.id);
}
export async function sharedTake() {
  const db = await open();
  const t = db.transaction('shared', 'readwrite');
  const s = t.objectStore('shared');
  const v = await req(s.get('last'));
  s.delete('last');
  await done(t);
  return v || null;
}
