import { ReelProject } from '../types/timeline';

const DB_NAME = 'captionglow_local_device_db';
const DB_VERSION = 1;
const VIDEO_STORE = 'local_videos';
const PROJECT_LS_KEY = 'captionglow_local_projects_v1';

export interface LocalVideoRecord {
  projectId: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  blob: Blob;
  savedAt: string;
}

export interface LocalProjectSnapshot {
  id: string;
  title: string;
  languageId: string;
  durationSec: number;
  updatedAt: string;
  templateName: string;
  project: ReelProject;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VIDEO_STORE)) {
        db.createObjectStore(VIDEO_STORE, { keyPath: 'projectId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveLocalVideoBlob(
  projectId: string,
  file: File | Blob,
  fileName: string
): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readwrite');
      const store = tx.objectStore(VIDEO_STORE);
      const record: LocalVideoRecord = {
        projectId,
        fileName,
        sizeBytes: file.size,
        mimeType: file.type || 'video/mp4',
        blob: file,
        savedAt: new Date().toISOString(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op if storage quota reached or private browsing disables IDB
  }
}

export async function getLocalVideoBlob(projectId: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    const record = await new Promise<LocalVideoRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readonly');
      const req = tx.objectStore(VIDEO_STORE).get(projectId);
      req.onsuccess = () => resolve(req.result as LocalVideoRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record?.blob || null;
  } catch {
    return null;
  }
}

export async function getLocalVideoObjectUrl(projectId: string): Promise<string | null> {
  const blob = await getLocalVideoBlob(projectId);
  return blob ? URL.createObjectURL(blob) : null;
}

export async function getLocalStorageStats(): Promise<{
  videoCount: number;
  totalBytes: number;
  projectCount: number;
}> {
  const projects = listLocalProjectSnapshots();
  try {
    const db = await openMediaDb();
    const stats = await new Promise<{ videoCount: number; totalBytes: number }>(
      (resolve, reject) => {
        const tx = db.transaction(VIDEO_STORE, 'readonly');
        const req = tx.objectStore(VIDEO_STORE).getAll();
        req.onsuccess = () => {
          const items = (req.result as LocalVideoRecord[]) || [];
          const totalBytes = items.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
          resolve({ videoCount: items.length, totalBytes });
        };
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    return { ...stats, projectCount: projects.length };
  } catch {
    return { videoCount: 0, totalBytes: 0, projectCount: projects.length };
  }
}

export async function clearAllLocalVideos(): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readwrite');
      tx.objectStore(VIDEO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export function listLocalProjectSnapshots(): LocalProjectSnapshot[] {
  try {
    const raw = localStorage.getItem(PROJECT_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalProjectSnapshot(project: ReelProject): void {
  try {
    const list = listLocalProjectSnapshots().filter((p) => p.id !== project.id);
    const entry: LocalProjectSnapshot = {
      id: project.id,
      title: project.title,
      languageId: project.languageId,
      durationSec: project.durationSec,
      updatedAt: new Date().toISOString(),
      templateName: project.style.presetName,
      project,
    };
    localStorage.setItem(PROJECT_LS_KEY, JSON.stringify([entry, ...list].slice(0, 25)));
  } catch {
    // Ignore quota overflow
  }
}

export function getLocalProjectSnapshot(id: string): ReelProject | null {
  const found = listLocalProjectSnapshots().find((p) => p.id === id);
  return found?.project || null;
}

export function deleteLocalProjectSnapshot(id: string): void {
  try {
    const list = listLocalProjectSnapshots().filter((p) => p.id !== id);
    localStorage.setItem(PROJECT_LS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}
