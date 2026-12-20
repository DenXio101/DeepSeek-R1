// Up next, kept songs and honest scoring: keep a YouTube song with its timing fix, find it after a
// reload with no lyric lookup, load a suggestion in one tap, remove a kept song; the result screen
// offers Up next and Keep, and says what a mic score was judged on.
import { ensureServer, exists, fixtures, makeChecker, openApp, sleep, text, tid, uploadFile, withBrowser } from "./lib.mjs";

const { ok, done } = makeChecker("verify-upnext");
const fx = fixtures();
await ensureServer();
const KEY = "lyricglow.songs.v1";
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]"), KEY);
const onStage = (page, id) => page.waitForFunction((v) => document.querySelector("[data-testid=youtube-stage]")?.getAttribute("data-video-id") === v, id, { timeout: 8000 });
const useLyrics = async (page, title) => {
  await page.click(tid("btn-find-song"));
  await page.fill(tid("song-search-input"), title);
  await page.waitForSelector(tid("song-use-0"));
  await sleep(700);
  const idx = await page.$$eval(`${tid("song-results")} .song-hit`, (els, t) => els.findIndex((e) => (e.textContent || "").includes(t)), title);
  await page.click(tid(`song-use-${idx}`));
};

await withBrowser({}, async (browser) => {
  const page = await openApp(browser);
  ok((await stored(page)).length === 0, "nothing is stored before Keep is tapped");

  await useLyrics(page, "Lantern Song");
  await page.fill(tid("youtube-url-input"), "https://www.youtube.com/watch?v=abc123XYZ00");
  await page.click(tid("youtube-load"));
  await onStage(page, "abc123XYZ00");
  await sleep(500);
  ok((await stored(page)).length === 0, "loading a song stores nothing by itself");

  // keep it, then fix the timing: the kept copy follows
  await page.click(tid("btn-find-song"));
  await page.waitForSelector(tid("panel-keep-song"));
  await page.click(tid("panel-keep-song"));
  await sleep(200);
  let lib = await stored(page);
  ok(lib.length === 1 && lib[0].id === "yt:abc123XYZ00" && lib[0].title === "Lantern Song", "Keep stores the song under its video id");
  ok(lib[0].track.lines.length > 0 && !("audio" in lib[0]), "kept: lyrics and video id, no audio");
  ok((await text(page, "panel-keep-song")).startsWith("Kept"), "the button shows Kept");
  await page.click(tid("nudge-plus-5"));
  await sleep(300);
  lib = await stored(page);
  ok(Math.abs((lib[0].track.offset ?? 0) - 0.5) < 0.001, `a later timing fix is kept too (offset ${lib[0].track.offset})`);

  // Up next in the panel
  await page.waitForSelector(tid("upnext-panel-0"));
  const first = await text(page, "upnext-panel-0");
  ok(/Second Song/.test(first) && /Similar/.test(first), `Up next lists a similar song first ("${first}")`);
  ok(!(await page.$$eval(`${tid("upnext-panel")} .upnext-title`, (els) => els.map((e) => e.textContent))).includes("Lantern Song"), "the current song is not suggested");
  const size = await page.$eval(tid("upnext-panel-0"), (e) => e.getBoundingClientRect().height);
  ok(size >= 44, `suggestion rows are ≥ 44 px tall (${Math.round(size)})`);
  await page.click(tid("song-panel-close"));

  // after a reload the kept song is there and loads without a lyric lookup
  await page.reload();
  await page.waitForSelector("[data-testid=app-root]");
  let lyricLookups = 0;
  page.on("request", (r) => {
    if (/lrclib\.net/.test(r.url())) lyricLookups++;
  });
  await page.click(tid("btn-find-song"));
  await page.waitForSelector(tid("kept-0"));
  ok(/Lantern Song/.test(await text(page, "kept-0")), "the kept song is listed after a reload");
  await page.click(tid("kept-sing-0"));
  await onStage(page, "abc123XYZ00");
  await sleep(900);
  ok(lyricLookups === 0, "a kept song loads with its own lyrics (no lookup)");
  await page.click(tid("btn-find-song"));
  ok(/\+0\.5/.test(await page.$eval(tid("song-panel"), (e) => e.textContent ?? "")), "the kept timing fix (+0.5 s) is applied");

  // one tap on a suggestion loads that song
  await page.waitForSelector(tid("upnext-panel-0"));
  await page.click(tid("upnext-panel-0"));
  await page.waitForFunction(() => {
    const v = document.querySelector("[data-testid=youtube-stage]")?.getAttribute("data-video-id");
    return !!v && v !== "abc123XYZ00";
  }, null, { timeout: 8000 });
  ok(!(await exists(page, "song-panel")), "picking a suggestion closes the sheet and loads a video");

  // remove
  await page.click(tid("btn-find-song"));
  await page.waitForSelector(tid("kept-remove-0"));
  await page.click(tid("kept-remove-0"));
  await sleep(200);
  ok((await stored(page)).length === 0 && (await page.evaluate((k) => localStorage.getItem(k), KEY)) === null, "Remove deletes the song and its storage key");
  await page.context().close();
});

// result screen: Up next + Keep, and what the score was judged on
await withBrowser({ mic: fx.mic220 }, async (browser) => {
  const page = await openApp(browser, { mic: true });
  await useLyrics(page, "Lantern Song");
  await page.click(tid("song-panel-close")).catch(() => {});
  await uploadFile(page, fx.beat);
  await page.click(tid("mic-toggle"));
  await page.waitForSelector(`${tid("mic-toggle")}[aria-checked=true]`, { timeout: 10000 });
  await page.click(tid("btn-play"));
  await sleep(4500);
  await page.$eval(tid("audio-element"), (el) => {
    el.currentTime = Math.max(0, el.duration - 0.05);
  });
  await page.waitForSelector(tid("grade-screen"), { timeout: 8000 });
  ok(await exists(page, "upnext-grade"), "the result screen offers Up next");
  ok(await exists(page, "btn-keep-song"), "the result screen offers Keep this song");
  if (await exists(page, "grade-letter")) {
    const tag = await text(page, "grade-tag");
    const basis = await text(page, "grade-basis");
    ok(tag === "Timing only" || tag === "Not reliable", `a score without melody is labelled ("${tag}")`);
    ok(basis.length > 40, "the result says what was judged");
  } else {
    ok(false, "expected a mic score on the result screen");
  }
  await page.click(tid("btn-keep-song"));
  await sleep(200);
  ok((await text(page, "btn-keep-song")).startsWith("Kept"), "Keep on the result screen stores the song");
  const lib = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]"), KEY);
  ok(lib.length === 1 && lib[0].id.startsWith("ly:") && !lib[0].videoId, "a song sung to a local file is kept as lyrics only");
  await page.click(tid("upnext-grade-0"));
  await sleep(600);
  ok(!(await exists(page, "grade-screen")), "picking from Up next leaves the result screen");
  await page.context().close();
});
done();
