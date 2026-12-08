/**
 * [INPUT]: depends on AiOutlineItem from ../../lib/aiPrompts, EditableSlide from ./AiSlideCard
 * [OUTPUT]: exports ModeResultCache, OutlineCache, slide/stream ID factories, moveListItem, and recent-topics localStorage helpers
 * [POS]: pure state & persistence helpers inside src/components/ai/, keeping useAiStudioState cleanly under 800 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { AiOutlineItem } from '../../lib/aiPrompts';
import type { EditableSlide } from './AiSlideCard';

export interface ModeResultCache {
  slides: EditableSlide[];
  captionText: string;
  latencyMs: number | null;
}

export interface OutlineCache {
  items: AiOutlineItem[];
  latencyMs: number | null;
}

const RECENT_TOPICS_KEY = 'joka.ai.recentTopics';

let nextSlideSeq = 1;
let nextStreamSeq = 1;

export function createSlide(text: string): EditableSlide {
  return { id: `ai-slide-${nextSlideSeq++}`, text };
}

export function nextStreamId(): string {
  return `ai-stream-${Date.now()}-${nextStreamSeq++}`;
}

export function blocksToSlides(blocks: string[]): EditableSlide[] {
  return blocks.map(createSlide);
}

export function moveListItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
}

export function loadRecentTopics(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_TOPICS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveRecentTopics(list: string[]) {
  try {
    window.localStorage.setItem(RECENT_TOPICS_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
