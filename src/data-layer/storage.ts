export function loadFromStorage<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : JSON.parse(raw) as T;
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('Penyimpanan browser penuh. Perubahan gagal disimpan.', { cause: error });
    }
    throw new Error('Penyimpanan browser tidak dapat ditulis.', { cause: error });
  }
}

export function removeFromStorage(key: string): void {
  localStorage.removeItem(key);
}
