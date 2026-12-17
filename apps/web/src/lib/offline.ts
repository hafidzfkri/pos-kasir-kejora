const DB_NAME = 'kejora_pos_offline_db';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB tidak tersedia'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('catalog')) {
        db.createObjectStore('catalog', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('offline_tx_queue')) {
        db.createObjectStore('offline_tx_queue', { keyPath: 'clientTxId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCatalogCache(products: any[]): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction('catalog', 'readwrite');
    tx.objectStore('catalog').put({ key: 'products', data: products, updatedAt: Date.now() });
  } catch {
    // Ignore storage errors
  }
}

export async function loadCatalogCache(): Promise<any[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction('catalog', 'readonly');
      const req = tx.objectStore('catalog').get('products');
      req.onsuccess = () => resolve(req.result?.data || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export interface QueuedOfflineTx {
  clientTxId: string;
  items: Array<{ unitId: string; qty: number }>;
  paymentMethod: 'CASH';
  cashReceived: number;
  createdAt: string;
  previewInvoice: string;
  grandTotal: number;
}

export async function enqueueOfflineTx(txData: QueuedOfflineTx): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('offline_tx_queue', 'readwrite');
    tx.objectStore('offline_tx_queue').put(txData);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOfflineTxQueue(): Promise<QueuedOfflineTx[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction('offline_tx_queue', 'readonly');
      const req = tx.objectStore('offline_tx_queue').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineTx(clientTxId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('offline_tx_queue', 'readwrite');
    tx.objectStore('offline_tx_queue').delete(clientTxId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
