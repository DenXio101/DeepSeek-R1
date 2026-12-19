// ─── Listener: grabs a few seconds from the room mic and asks the server who's playing ──
import type { RecognizeResult } from "../model/acr";
import { downsample, encodeWav16 } from "../model/wav";

export const CAPTURE_S = 6;
/** Native shells (Capacitor) load from an app origin, so the API lives on the web host. */
export const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");
export const TARGET_RATE = 8000;

export interface Capture {
  wav: ArrayBuffer;
  sampleSeconds: number;
  /** performance.now() when the last sample was recorded */
  captureEnd: number;
}

export type RecognizeOutcome = (RecognizeResult & { status: number }) | { ok: false; status: 0; code: -9; error: string };

/**
 * Owns its own microphone stream (separate from the scoring mic, so Listen never switches
 * scoring on). Capture = AudioWorklet tap → muted gain → destination; nothing is audible.
 * Browsers without AudioWorklet fall back to the deprecated ScriptProcessor.
 */
const workletReady = new WeakMap<BaseAudioContext, Promise<boolean>>();

/** register the capture processor once per context; false when the browser can't */
function loadCaptureWorklet(ctx: AudioContext): Promise<boolean> {
  let p = workletReady.get(ctx);
  if (!p) {
    p =
      ctx.audioWorklet && typeof AudioWorkletNode !== "undefined"
        ? ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}capture-processor.js`).then(
            () => true,
            () => false,
          )
        : Promise.resolve(false);
    workletReady.set(ctx, p);
  }
  return p;
}

export class Listener {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private useWorklet = false;

  get open(): boolean {
    return !!this.stream;
  }

  async start(ctx: AudioContext): Promise<void> {
    if (this.stream) return;
    this.ctx = ctx;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      video: false,
    });
    this.stream = stream;
    this.source = ctx.createMediaStreamSource(stream);
    this.useWorklet = await loadCaptureWorklet(ctx);
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    try {
      this.source?.disconnect();
    } catch {
      /* already gone */
    }
    this.stream = null;
    this.source = null;
  }

  /** record `seconds` of mono audio and return it as an 8 kHz 16-bit WAV */
  capture(seconds = CAPTURE_S): Promise<Capture> {
    const ctx = this.ctx;
    const source = this.source;
    if (!ctx || !source) return Promise.reject(new Error("Listener is not open."));
    return new Promise<Capture>((resolve, reject) => {
      const want = Math.ceil(ctx.sampleRate * seconds);
      const chunks: Float32Array[] = [];
      let got = 0;
      const mute = ctx.createGain();
      mute.gain.value = 0;
      let done = false;
      let tap: AudioNode | null = null;
      const finish = (err?: Error) => {
        if (done) return;
        done = true;
        try {
          if (tap) {
            source.disconnect(tap);
            tap.disconnect();
            if (tap instanceof AudioWorkletNode) tap.port.onmessage = null;
          }
          mute.disconnect();
        } catch {
          /* ignore */
        }
        if (err) {
          reject(err);
          return;
        }
        const all = new Float32Array(got);
        let off = 0;
        for (const c of chunks) {
          all.set(c, off);
          off += c.length;
        }
        const mono = downsample(all, ctx.sampleRate, TARGET_RATE);
        resolve({ wav: encodeWav16(mono, TARGET_RATE), sampleSeconds: mono.length / TARGET_RATE, captureEnd: performance.now() });
      };
      const push = (data: Float32Array) => {
        if (done) return;
        chunks.push(data);
        got += data.length;
        if (got >= want) finish();
      };
      if (this.useWorklet) {
        const node = new AudioWorkletNode(ctx, "lyricglow-capture", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
        node.port.onmessage = (e: MessageEvent<Float32Array>) => push(e.data);
        tap = node;
      } else {
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        proc.onaudioprocess = (e) => push(new Float32Array(e.inputBuffer.getChannelData(0)));
        tap = proc;
      }
      source.connect(tap);
      tap.connect(mute);
      mute.connect(ctx.destination);
      window.setTimeout(() => finish(got > 0 ? undefined : new Error("The microphone produced no audio.")), seconds * 1000 + 4000);
    });
  }
}

/**
 * Ask the server whether recognition is set up, before the microphone opens.
 * false = not configured; true = configured; null = couldn't tell (older server, offline).
 */
export async function recognitionConfigured(signal?: AbortSignal): Promise<boolean | null> {
  try {
    const res = await fetch(`${API_BASE}/api/recognize`, { method: "GET", signal });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { configured?: unknown } | null;
    return typeof data?.configured === "boolean" ? data.configured : null;
  } catch {
    return null;
  }
}

/** POST the snippet to our server function; never throws */
export async function recognize(wav: ArrayBuffer, signal?: AbortSignal): Promise<RecognizeOutcome> {
  try {
    const res = await fetch(`${API_BASE}/api/recognize`, { method: "POST", headers: { "content-type": "audio/wav" }, body: wav, signal });
    const data = (await res.json().catch(() => null)) as RecognizeResult | null;
    if (!data) return { ok: false, status: res.status, code: -8, error: `Recognition server error (${res.status}).` };
    return { ...data, status: res.status };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return { ok: false, status: 0, code: -9, error: "cancelled" };
    return { ok: false, status: 0, code: -9, error: "Couldn't reach the recognition server." };
  }
}
