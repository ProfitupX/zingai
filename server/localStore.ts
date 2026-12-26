import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ClipFactorySession } from '../src/types/clipFactory';
import { ReelProject, StyleDNA } from '../src/types/timeline';

export interface SavedStyleRecord {
  id: string;
  createdAt: string;
  style: StyleDNA;
}

export interface SavedProjectSummary {
  id: string;
  updatedAt: string;
  title: string;
  durationSec: number;
  languageId: string;
  presetName: string;
}

interface StoredProjectRecord extends SavedProjectSummary {
  project: ReelProject;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STYLES_FILE = path.join(DATA_DIR, 'styles.json');
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json');
const CLIP_SESSIONS_FILE = path.join(DATA_DIR, 'clipSessions.json');

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJsonArray<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(filePath: string, data: T[]) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

export function listSavedStyles(): SavedStyleRecord[] {
  return readJsonArray<SavedStyleRecord>(STYLES_FILE);
}

export function saveExtractedStyle(style: StyleDNA): SavedStyleRecord {
  const list = listSavedStyles();
  const record: SavedStyleRecord = {
    id: uuidv4(),
    createdAt: new Date().toISOString(),
    style,
  };
  const updated = [record, ...list].slice(0, 30);
  writeJsonArray(STYLES_FILE, updated);
  return record;
}

export function deleteSavedStyle(id: string): void {
  const list = listSavedStyles().filter((s) => s.id !== id);
  writeJsonArray(STYLES_FILE, list);
}

export function listSavedProjects(): SavedProjectSummary[] {
  return readJsonArray<StoredProjectRecord>(PROJECTS_FILE).map(
    ({ project: _proj, ...summary }) => summary
  );
}

export function getSavedProject(id: string): ReelProject | null {
  const found = readJsonArray<StoredProjectRecord>(PROJECTS_FILE).find((p) => p.id === id);
  return found?.project || null;
}

export function saveProjectLocal(project: ReelProject): SavedProjectSummary {
  const list = readJsonArray<StoredProjectRecord>(PROJECTS_FILE).filter(
    (p) => p.id !== project.id
  );
  const record: StoredProjectRecord = {
    id: project.id,
    updatedAt: new Date().toISOString(),
    title: project.title,
    durationSec: project.durationSec,
    languageId: project.languageId,
    presetName: project.style.presetName,
    project,
  };
  const updated = [record, ...list].slice(0, 30);
  writeJsonArray(PROJECTS_FILE, updated);
  const { project: _p, ...summary } = record;
  return summary;
}

export function deleteSavedProject(id: string): void {
  const list = readJsonArray<StoredProjectRecord>(PROJECTS_FILE).filter((p) => p.id !== id);
  writeJsonArray(PROJECTS_FILE, list);
}

export function listClipSessions(): ClipFactorySession[] {
  return readJsonArray<ClipFactorySession>(CLIP_SESSIONS_FILE);
}

export function getClipSession(id: string): ClipFactorySession | null {
  return listClipSessions().find((s) => s.id === id) || null;
}

export function saveClipSession(session: ClipFactorySession): ClipFactorySession {
  const list = listClipSessions().filter((s) => s.id !== session.id);
  const updatedSession: ClipFactorySession = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  writeJsonArray(CLIP_SESSIONS_FILE, [updatedSession, ...list].slice(0, 20));
  return updatedSession;
}

export function deleteClipSession(id: string): void {
  const list = listClipSessions().filter((s) => s.id !== id);
  writeJsonArray(CLIP_SESSIONS_FILE, list);
}
