const prefix = 'jpc-attachment:';
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('jpc-attachments', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Penyimpanan lampiran tidak dapat dibuka.'));
  });
  return database;
}

async function readFile(id: string) {
  const db = await openDatabase();
  return new Promise<string>((resolve, reject) => {
    const request = db.transaction('images').objectStore('images').get(id);
    request.onsuccess = () => typeof request.result === 'string'
      ? resolve(request.result)
      : reject(new Error('Lampiran tidak ditemukan di browser.'));
    request.onerror = () => reject(new Error('Lampiran gagal dibaca.'));
  });
}

async function writeFile(file: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(file));
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('images', 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(new Error('Lampiran gagal disimpan di browser.'));
    transaction.objectStore('images').put(file, id);
  });
  return prefix + id;
}

export async function mapAttachments<T>(record: T, operation: 'store' | 'load'): Promise<T> {
  const pending = new Map<string, Promise<string>>();
  async function walk(value: unknown): Promise<unknown> {
    if (typeof value === 'string') {
      if (operation === 'store' && /^data:(?:image\/(?:png|jpeg|webp|gif|avif|bmp|heic)|application\/pdf|video\/(?:mp4|webm));base64,/i.test(value)) {
        if (!pending.has(value)) pending.set(value, writeFile(value));
        return pending.get(value);
      }
      if (operation === 'load' && value.startsWith(prefix)) {
        if (!pending.has(value)) pending.set(value, readFile(value.slice(prefix.length)));
        return pending.get(value);
      }
    }
    if (Array.isArray(value)) return Promise.all(value.map(walk));
    if (value && typeof value === 'object') {
      return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, entry]) => [key, await walk(entry)])));
    }
    return value;
  }
  return await walk(record) as T;
}
