// ─── GET /api/suggest?title=…&artist=… — "what should we sing next?" ─────────
// Looks the song up in Deezer's public catalogue (no key needed) and returns a short
// list of songs by the same artist and by related artists. Runs on the server so the
// browser needs no cross-origin access; nothing about the caller is stored.
import type { IncomingMessage, ServerResponse } from "node:http";

// NOTE: only `import type` from src — Vercel compiles this file on its own (see recognize.ts).

export interface SuggestedSong {
  title: string;
  artist: string;
}

/** "Song (Remastered 2011)" / "Song - Radio Edit" → "Song" */
export function cleanSongTitle(raw: string): string {
  return raw
    .replace(/\s*[([][^)\]]*(remaster|version|edit|mix|live|mono|stereo|deluxe|bonus|from |feat\.?|with )[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+.*(remaster|version|edit|mix|live|mono|stereo).*$/i, "")
    .trim();
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const songKey = (s: SuggestedSong) => `${norm(cleanSongTitle(s.title))}|${norm(s.artist)}`;

/**
 * Same-artist songs first (at most two), then one song at a time from each related
 * artist so the list stays varied. The song being sung is never suggested.
 */
export function mergeSuggestions(current: SuggestedSong, sameArtist: SuggestedSong[], related: SuggestedSong[][], max = 10): SuggestedSong[] {
  const out: SuggestedSong[] = [];
  const seen = new Set<string>([songKey(current)]);
  const currentTitle = norm(cleanSongTitle(current.title));
  const push = (s: SuggestedSong | undefined): boolean => {
    if (!s || !s.title || !s.artist) return false;
    const clean = { title: cleanSongTitle(s.title), artist: s.artist };
    const k = songKey(clean);
    if (!clean.title || seen.has(k) || norm(clean.title) === currentTitle) return false;
    seen.add(k);
    out.push(clean);
    return true;
  };
  let same = 0;
  for (const s of sameArtist) {
    if (same >= 2 || out.length >= max) break;
    if (push(s)) same++;
  }
  const longest = related.reduce((n, r) => Math.max(n, r.length), 0);
  for (let i = 0; i < longest && out.length < max; i++) {
    for (const r of related) {
      if (out.length >= max) break;
      push(r[i]);
    }
  }
  return out;
}

const DEEZER = "https://api.deezer.com";
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > MAX_PER_WINDOW;
}

function send(res: ServerResponse, body: unknown, status = 200, cache = "no-store"): void {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", cache);
  res.end(JSON.stringify(body));
}

interface DeezerTrack {
  title?: string;
  artist?: { id?: number; name?: string };
}
interface DeezerList<T> {
  data?: T[];
}

async function deezer<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${DEEZER}${path}`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

const toSong = (t: DeezerTrack): SuggestedSong => ({ title: t.title ?? "", artist: t.artist?.name ?? "" });

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== "GET") {
    send(res, { ok: false, error: "Use GET with title and artist." }, 405);
    return;
  }
  const fwd = req.headers["x-forwarded-for"];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim() || "anon";
  if (limited(ip)) {
    send(res, { ok: false, error: "Too many requests — try again in a minute." }, 429);
    return;
  }
  const url = new URL(req.url ?? "/", "http://localhost");
  const title = (url.searchParams.get("title") ?? "").trim().slice(0, 120);
  const artist = (url.searchParams.get("artist") ?? "").trim().slice(0, 120);
  if (title.length < 2) {
    send(res, { ok: false, error: "A song title is needed." }, 400);
    return;
  }

  const strict = artist ? `artist:"${artist}" track:"${title}"` : title;
  let found = await deezer<DeezerList<DeezerTrack>>(`/search?q=${encodeURIComponent(strict)}&limit=1`);
  if (!found?.data?.length && artist) found = await deezer<DeezerList<DeezerTrack>>(`/search?q=${encodeURIComponent(`${title} ${artist}`)}&limit=1`);
  const artistId = found?.data?.[0]?.artist?.id;
  if (!artistId) {
    send(res, { ok: true, suggestions: [] }, 200, "public, s-maxage=3600");
    return;
  }

  const [top, relatedArtists] = await Promise.all([
    deezer<DeezerList<DeezerTrack>>(`/artist/${artistId}/top?limit=6`),
    deezer<DeezerList<{ id?: number }>>(`/artist/${artistId}/related?limit=5`),
  ]);
  const relatedIds = (relatedArtists?.data ?? []).map((a) => a.id).filter((id): id is number => typeof id === "number");
  const relatedTops = await Promise.all(relatedIds.map((id) => deezer<DeezerList<DeezerTrack>>(`/artist/${id}/top?limit=2`)));

  const suggestions = mergeSuggestions(
    { title, artist: artist || (found?.data?.[0]?.artist?.name ?? "") },
    (top?.data ?? []).map(toSong),
    relatedTops.map((r) => (r?.data ?? []).map(toSong)),
  );
  send(res, { ok: true, suggestions }, 200, "public, s-maxage=86400, stale-while-revalidate=604800");
}
