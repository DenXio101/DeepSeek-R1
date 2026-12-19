// Listen mode: set-up probe before the mic opens, AudioWorklet capture → 8 kHz WAV, clean console.
import { ensureServer, exists, fixtures, makeChecker, openApp, sleep, tid, withBrowser } from "./lib.mjs";

const { ok, done } = makeChecker("verify-listen");
const fx = fixtures();
await ensureServer();

async function run(browser, configured) {
  const page = await openApp(browser, { mic: true });
  const log = [];
  const posts = [];
  let gets = 0;
  page.on("console", (m) => log.push(`${m.type()}: ${m.text()}`));
  await page.route(/\/api\/recognize/, (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      gets++;
      return route.fulfill({ json: { ok: true, configured } });
    }
    posts.push(req.postDataBuffer());
    return route.fulfill({ json: { ok: true, match: null, code: 1001 } });
  });
  await page.evaluate(() => {
    window.__gum = 0;
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (c) => {
      window.__gum++;
      return real(c);
    };
  });
  await page.click(tid("btn-find-song"));
  await page.click(tid("listen-start"));
  return { page, log, posts, gets: () => gets };
}

await withBrowser({ mic: fx.mic220 }, async (browser) => {
  // recognition set up → one capture reaches the server as a WAV
  {
    const { page, log, posts, gets } = await run(browser, true);
    for (let i = 0; i < 60 && !posts.length; i++) await sleep(250);
    ok(gets() === 1, `set-up asked once before listening (${gets()})`);
    ok(posts.length >= 1, "a capture was sent");
    const wav = posts[0];
    ok(!!wav && wav.subarray(0, 4).toString() === "RIFF" && wav.subarray(8, 12).toString() === "WAVE", "body is a WAV file");
    const seconds = wav ? (wav.length - 44) / 2 / 8000 : 0;
    ok(seconds > 5.5 && seconds < 7.5, `about 6 s of 8 kHz mono (${seconds.toFixed(2)} s)`);
    let peak = 0;
    if (wav) for (let i = 44; i + 1 < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    ok(peak > 500, `the capture carries the microphone signal (peak ${peak})`);
    ok(await page.evaluate(() => typeof AudioWorkletNode !== "undefined"), "AudioWorklet available in this browser");
    ok(!log.some((l) => /ScriptProcessor/i.test(l)), "no ScriptProcessor deprecation warning");
    ok(!log.some((l) => l.startsWith("error")), `console has no errors (${log.filter((l) => l.startsWith("error")).join(" | ") || "none"})`);
    ok(await exists(page, "listen-pill"), "listen pill on stage");
    await page.context().close();
  }
  // recognition not set up → told before the microphone opens, nothing uploaded, console clean
  {
    const { page, log, posts } = await run(browser, false);
    await sleep(2500);
    ok((await page.evaluate(() => window.__gum)) === 0, "microphone never opened");
    ok(posts.length === 0, "nothing was uploaded");
    ok(!(await exists(page, "listen-pill")), "listen mode stopped itself");
    ok(await page.evaluate(() => document.body.innerText.includes("isn't set up yet")), "the reason is shown");
    ok(!log.some((l) => l.startsWith("error")), `console has no errors (${log.filter((l) => l.startsWith("error")).join(" | ") || "none"})`);
    await page.context().close();
  }
});
done();
