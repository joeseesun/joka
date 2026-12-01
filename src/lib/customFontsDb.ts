/**
 * [INPUT]: depends on PosterFont from ../core/types and registerCustomFontFace from ../core/fonts
 * [OUTPUT]: exports CustomFontRecord, listCustomFonts, saveCustomFontFile, deleteCustomFont, hydrateCustomFonts
 * [POS]: IndexedDB persistence manager for user-imported local font files (.ttf/.otf/.woff2) inside lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterFont } from '../core/types';
import { registerCustomFontFace } from '../core/fonts';

export interface CustomFontRecord {
  id: string;
  name: string;
  family: string;
  fileName: string;
  buffer: ArrayBuffer;
  addedAt: number;
}

const DB_NAME = 'inkcard_custom_fonts';
const STORE_NAME = 'fonts';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function toPosterFont(rec: CustomFontRecord): PosterFont {
  return {
    id: rec.id,
    name: rec.name,
    enName: rec.fileName,
    family: rec.family,
    category: 'custom',
    weight: 400,
    tag: '本地字体',
    description: `已导入本地字体 (${rec.fileName})`,
    isCustom: true,
  };
}

export async function listCustomFonts(): Promise<CustomFontRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as CustomFontRecord[]) ?? [];
        items.sort((a, b) => b.addedAt - a.addedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function hydrateCustomFonts(): Promise<PosterFont[]> {
  const records = await listCustomFonts();
  const loaded: PosterFont[] = [];
  for (const rec of records) {
    const ok = await registerCustomFontFace(rec.family, rec.buffer, 400);
    if (ok) loaded.push(toPosterFont(rec));
  }
  return loaded;
}

export async function saveCustomFontFile(file: File): Promise<PosterFont> {
  const buffer = await file.arrayBuffer();
  const baseName = file.name.replace(/\.(ttf|otf|woff2?|ttc)$/i, '').trim() || '自定义字体';
  const id = `custom-${Date.now().toString(36)}`;
  const family = `InkCustom_${id}`;

  const ok = await registerCustomFontFace(family, buffer, 400);
  if (!ok) {
    throw new Error('字体文件解析失败，请确认是有效的 TTF / OTF / WOFF2 文件');
  }

  const record: CustomFontRecord = {
    id,
    name: baseName,
    family,
    fileName: file.name,
    buffer,
    addedAt: Date.now(),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return toPosterFont(record);
}

export async function deleteCustomFont(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
