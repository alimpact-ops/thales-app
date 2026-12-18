import type { ThalesDocument } from '../types/document';

const DB_NAME = 'thales_local_db';
const STORE_NAME = 'projects';
const AUTOSAVE_KEY = 'current_autosave';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAutosave(doc: ThalesDocument): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(doc, AUTOSAVE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAutosave(): Promise<ThalesDocument | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(AUTOSAVE_KEY);
    req.onsuccess = () => resolve((req.result as ThalesDocument | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export function downloadThalesFile(doc: ThalesDocument): void {
  const safeName = (doc.name || 'THALES_Project').replace(/[^a-zA-Z0-9_-]/g, '_');
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.thales.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseThalesFile(file: File): Promise<ThalesDocument> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<ThalesDocument>;
  if (!parsed || !parsed.artboard || !parsed.canvasJson) {
    throw new Error('Format file .thales.json tidak valid.');
  }
  return {
    version: parsed.version ?? '1.0.0',
    id: parsed.id ?? `doc_${Date.now()}`,
    name: parsed.name ?? file.name.replace(/\.thales\.json$/i, ''),
    updatedAt: Date.now(),
    artboard: {
      widthMM: Number(parsed.artboard.widthMM) || 105,
      heightMM: Number(parsed.artboard.heightMM) || 60,
      bleedMM: Number(parsed.artboard.bleedMM) || 3,
      safeMM: Number(parsed.artboard.safeMM) || 5,
      backgroundColor: parsed.artboard.backgroundColor || '#ffffff',
    },
    canvasJson: parsed.canvasJson,
  };
}
