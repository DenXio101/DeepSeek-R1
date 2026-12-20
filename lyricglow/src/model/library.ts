// Songs kept on this device. Nothing is stored until the singer taps "Keep this song";
// a kept song holds its lyrics, timing fix and (for YouTube) the video id — never audio.
import type { Track } from "../lyrics";
import type { VideoMeta } from "./songMatch";

export interface SavedSong {
  id: string;
  title: string;
  artist: string;
  track: Track;
  videoId?: string;
  meta?: VideoMeta | null;
  savedAt: number;
}

export const LIBRARY_KEY = "lyricglow.songs.v1";
export const LIBRARY_MAX = 200;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** one id per YouTube video, or per title + artist when there is no video */
export function songId(track: { title: string; artist: string }, videoId?: string): string {
  return videoId ? `yt:${videoId}` : `ly:${norm(track.title)}|${norm(track.artist)}`;
}

/** newest first; an existing entry with the same id is replaced, the list is capped */
export function upsertSong(list: readonly SavedSong[], song: SavedSong): SavedSong[] {
  return [song, ...list.filter((s) => s.id !== song.id)].slice(0, LIBRARY_MAX);
}

export function removeSong(list: readonly SavedSong[], id: string): SavedSong[] {
  return list.filter((s) => s.id !== id);
}

function isSavedSong(x: unknown): x is SavedSong {
  if (typeof x !== "object" || x === null) return false;
  const s = x as Partial<SavedSong>;
  return typeof s.id === "string" && typeof s.title === "string" && typeof s.artist === "string" && typeof s.track === "object" && s.track !== null && Array.isArray((s.track as Track).lines);
}

export function parseLibrary(raw: string | null): SavedSong[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isSavedSong).slice(0, LIBRARY_MAX) : [];
  } catch {
    return [];
  }
}

/** storage can be missing or blocked (private mode, embedded views): every call is guarded */
function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readLibrary(): SavedSong[] {
  try {
    return parseLibrary(storage()?.getItem(LIBRARY_KEY) ?? null);
  } catch {
    return [];
  }
}

/** false when the device refused the write (storage full or blocked) */
export function writeLibrary(list: readonly SavedSong[]): boolean {
  const store = storage();
  if (!store) return false;
  try {
    if (list.length === 0) store.removeItem(LIBRARY_KEY);
    else store.setItem(LIBRARY_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function libraryKilobytes(list: readonly SavedSong[]): number {
  return list.length ? Math.round(JSON.stringify(list).length / 1024) : 0;
}
