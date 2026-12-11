/**
 * lib/kv-events.ts
 *
 * KV-backed events list. Falls back to seeding from data/events.json on first load.
 */

import { kvSet } from './kv';
import { readSeeded, readSeededForWrite } from './kv-seeded';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { EventItem } from './types';

const KV_KEY = 'events_list';

function fromFile(): EventItem[] {
  try {
    const data = JSON.parse(readFileSync(join(process.cwd(), 'data', 'events.json'), 'utf-8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** For pages: never throws; a store outage shows the last list seen, read-only. */
export async function getEventsKV(): Promise<EventItem[]> {
  return (await readSeeded(KV_KEY, fromFile)).value;
}

/** For changes: the live list or StoreUnavailableError, so a fallback copy is never saved over it. */
const forWrite = () => readSeededForWrite(KV_KEY, fromFile, 'The events list');

export async function addEvent(event: Omit<EventItem, 'id'>): Promise<{ ok: boolean; event?: EventItem }> {
  const list = await forWrite();
  const newEvent: EventItem = {
    ...event,
    id: `evt_${Date.now()}`,
  };
  list.push(newEvent);
  // Keep sorted by date ascending
  list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  await kvSet(KV_KEY, list);
  return { ok: true, event: newEvent };
}

export async function updateEvent(id: string, updates: Partial<Omit<EventItem, 'id'>>): Promise<{ ok: boolean }> {
  const list = await forWrite();
  const idx = list.findIndex((e) => e.id === id);
  if (idx === -1) return { ok: false };
  list[idx] = { ...list[idx], ...updates };
  list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  await kvSet(KV_KEY, list);
  return { ok: true };
}

export async function deleteEvent(id: string): Promise<{ ok: boolean }> {
  const list = await forWrite();
  const updated = list.filter((e) => e.id !== id);
  if (updated.length === list.length) return { ok: false };
  await kvSet(KV_KEY, updated);
  return { ok: true };
}
