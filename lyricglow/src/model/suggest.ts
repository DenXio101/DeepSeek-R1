// "Up next": what to sing after this song. Similar songs come from /api/suggest;
// when that has nothing (offline, unknown song) the list is filled from songs kept
// on this device and a short list of karaoke standards, so it is never empty.
export interface Suggestion {
  title: string;
  artist: string;
  /** why it is on the list — shown as a small label */
  why: "similar" | "kept" | "classic";
}

const API_BASE = ((import.meta.env?.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const sameSong = (a: { title: string; artist: string }, b: { title: string; artist: string }): boolean =>
  norm(a.title) === norm(b.title) && (norm(a.artist) === norm(b.artist) || !norm(a.artist) || !norm(b.artist));

/** well-known sing-along songs used only to fill the list when nothing better is known */
export const CLASSICS: readonly { title: string; artist: string }[] = [
  { title: "Dancing Queen", artist: "ABBA" },
  { title: "Bohemian Rhapsody", artist: "Queen" },
  { title: "Don't Stop Believin'", artist: "Journey" },
  { title: "I Will Always Love You", artist: "Whitney Houston" },
  { title: "Sweet Caroline", artist: "Neil Diamond" },
  { title: "Livin' on a Prayer", artist: "Bon Jovi" },
  { title: "I Want It That Way", artist: "Backstreet Boys" },
  { title: "Total Eclipse of the Heart", artist: "Bonnie Tyler" },
  { title: "My Way", artist: "Frank Sinatra" },
  { title: "Wonderwall", artist: "Oasis" },
  { title: "Hey Jude", artist: "The Beatles" },
  { title: "Rolling in the Deep", artist: "Adele" },
  { title: "Take On Me", artist: "a-ha" },
  { title: "Girls Just Want to Have Fun", artist: "Cyndi Lauper" },
  { title: "I Will Survive", artist: "Gloria Gaynor" },
  { title: "Perfect", artist: "Ed Sheeran" },
  { title: "Careless Whisper", artist: "George Michael" },
  { title: "Stand by Me", artist: "Ben E. King" },
];

export const whyLabel = (w: Suggestion["why"]): string => (w === "similar" ? "Similar" : w === "kept" ? "Kept" : "Classic");

/**
 * Order: similar songs (up to four), then songs kept on this device, then standards.
 * The current song and anything already sung this session are left out.
 */
export function buildUpNext(input: {
  current: { title: string; artist: string } | null;
  similar: readonly { title: string; artist: string }[];
  kept: readonly { title: string; artist: string }[];
  sung: readonly { title: string; artist: string }[];
  max?: number;
}): Suggestion[] {
  const max = input.max ?? 6;
  const out: Suggestion[] = [];
  const skip = (s: { title: string; artist: string }) =>
    (input.current !== null && sameSong(s, input.current)) || input.sung.some((x) => sameSong(x, s)) || out.some((x) => sameSong(x, s));
  const take = (list: readonly { title: string; artist: string }[], why: Suggestion["why"], limit: number) => {
    let n = 0;
    for (const s of list) {
      if (out.length >= max || n >= limit) break;
      if (!s.title || skip(s)) continue;
      out.push({ title: s.title, artist: s.artist, why });
      n++;
    }
  };
  take(input.similar, "similar", 4);
  take(input.kept, "kept", 2);
  take(CLASSICS, "classic", max);
  return out;
}

export async function fetchSimilar(title: string, artist: string, signal?: AbortSignal): Promise<{ title: string; artist: string }[]> {
  const q = new URLSearchParams({ title, artist });
  const res = await fetch(`${API_BASE}/api/suggest?${q.toString()}`, { signal });
  if (!res.ok) return [];
  const body = (await res.json()) as { ok?: boolean; suggestions?: { title?: string; artist?: string }[] };
  return (body.suggestions ?? []).filter((s): s is { title: string; artist: string } => typeof s.title === "string" && typeof s.artist === "string");
}
