/**
 * [INPUT]: depends on ./kv and PosterInput from ../core/types
 * [OUTPUT]: exports listDraftHistory, saveDraftSnapshot, deleteDraftSnapshot
 * [POS]: lightweight recent-drafts history store inside src/lib/ so AI overwrites or new captures remain recoverable
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterInput } from '../core/types';
import { kvGet, kvSet } from './kv';

export interface DraftSnapshot {
  id: string;
  title: string;
  label: string;
  savedAt: number;
  input: PosterInput;
}

const DRAFT_HISTORY_KEY = 'joka_draft_history_v1';
const MAX_SNAPSHOTS = 12;

function summarizeText(text: string): string {
  const firstLine =
    text
      .split('\n')
      .map((l) => l.replace(/^[#>*\-=\s`]+/, '').trim())
      .find(Boolean) ?? '空白草稿';
  return firstLine.length > 26 ? `${firstLine.slice(0, 26)}…` : firstLine;
}

export async function listDraftHistory(): Promise<DraftSnapshot[]> {
  const list = await kvGet<DraftSnapshot[]>(DRAFT_HISTORY_KEY);
  return Array.isArray(list) ? list : [];
}

export async function saveDraftSnapshot(
  input: PosterInput,
  label = '手动备份',
): Promise<DraftSnapshot[]> {
  const trimmed = input.text.trim();
  if (!trimmed) return listDraftHistory();
  const current = await listDraftHistory();
  if (current[0] && current[0].input.text.trim() === trimmed) {
    return current;
  }
  const entry: DraftSnapshot = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: summarizeText(trimmed),
    label,
    savedAt: Date.now(),
    input: { ...input },
  };
  const next = [entry, ...current].slice(0, MAX_SNAPSHOTS);
  await kvSet(DRAFT_HISTORY_KEY, next);
  return next;
}

export async function deleteDraftSnapshot(id: string): Promise<DraftSnapshot[]> {
  const current = await listDraftHistory();
  const next = current.filter((d) => d.id !== id);
  await kvSet(DRAFT_HISTORY_KEY, next);
  return next;
}
