import { DURATION } from "../../src/film/cut";

export type TrailerHost = {
  getW: () => number;
  getH: () => number;
  getAudio: () => HTMLAudioElement;
  glCanvas: HTMLCanvasElement;
  getFx: () => number;
  getPhase: () => number;
  getLyric: () => string;
  getPlaying: () => boolean;
  setState: (patch: {
    t?: number;
    playing?: boolean;
    touched?: boolean;
    yaw?: number;
    pitch?: number;
    zoom?: number;
    vYaw?: number;
    vPitch?: number;
    dayShift?: number;
    dragging?: boolean;
    manualFrostAt?: number;
  }) => void;
  setExportSize: (w: number | null, h: number | null) => void;
  tapAt: (normX: number, normY: number) => void;
  triggerFreeze: () => void;
  hideUI: () => void;
};

type TouchDot = { x: number; y: number; hold?: number; ripple?: number };

const TOTAL_DURATION = 66.0;
type ExportPreset = { w: number; h: number };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (u: number) => {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/**
 * Automated two-act Trailer controller activated via `?trailer=1`:
 *   Act 1 (0..41.2s): Uninterrupted song + camera + lyrics + bass drops.
 *   Act 2 (41.2..66.0s): Choreographed showcase of every interactive gesture with clean 2D touch cues.
 */
export function createTrailer(host: TrailerHost) {
  const stageEl = document.getElementById("stage")!;
  const overlay = document.createElement("canvas");
  overlay.id = "trailFx";
  stageEl.appendChild(overlay);
  const octx = overlay.getContext("2d")!;

  const launcher = document.createElement("div");
  launcher.id = "trailLaunch";
  launcher.innerHTML = `
    <div class="trail-card">
      <div class="trail-title">it's horrible — trailer</div>
      <div class="trail-sub">act 1: uninterrupted · act 2: feature showcase</div>
      <div class="trail-actions">
        <button id="trailPlay" type="button">Watch Trailer</button>
        <button id="trailRec916" type="button">Record 9:16 (1080×1920)</button>
        <button id="trailRec45" type="button">Record 4:5 (1080×1350)</button>
      </div>
    </div>
  `;
  document.body.appendChild(launcher);

  const badge = document.createElement("div");
  badge.id = "trailBadge";
  document.body.appendChild(badge);

  let active = false;
  let exporting = false;
  let expW = 1080;
  let expH = 1920;
  let clock = 0;
  let act2AudioStarted = false;
  let didTap1 = false;
  let didTap2 = false;
  let didTap3 = false;
  let didTap4 = false;
  let didFreeze = false;
  let baseDayShift = 0;
  let lastCap = "";
  let capFade = 0;

  let recorder: MediaRecorder | null = null;
  let recChunks: Blob[] = [];
  let compCanvas: HTMLCanvasElement | null = null;
  let compCtx: CanvasRenderingContext2D | null = null;
  let recDest: MediaStreamAudioDestinationNode | null = null;
  let recAudioCtx: AudioContext | null = null;
  let recMime = "";

  function pickMime() {
    const prefs = [
      "video/mp4;codecs=avc1,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    return prefs.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) || "";
  }

  function finishRecording() {
    if (!recorder || recorder.state === "inactive") return;
    recorder.stop();
  }

  function resetTimeline() {
    clock = 0;
    act2AudioStarted = false;
    didTap1 = didTap2 = didTap3 = didTap4 = didFreeze = false;
    baseDayShift = 0;
    lastCap = "";
    capFade = 0;
  }

  async function start(preset: ExportPreset | null) {
    resetTimeline();
    exporting = Boolean(preset);
    expW = preset ? preset.w : 1080;
    expH = preset ? preset.h : 1920;
    document.body.classList.add("trailer-on");
    document.body.classList.toggle("trailer-export", exporting);
    launcher.classList.add("hide");
    host.hideUI();

    if (preset) {
      host.setExportSize(expW, expH);
      compCanvas = document.createElement("canvas");
      compCanvas.width = expW;
      compCanvas.height = expH;
      compCtx = compCanvas.getContext("2d")!;
    } else {
      host.setExportSize(null, null);
    }

    const audio = host.getAudio();
    audio.pause();
    audio.currentTime = 0;
    audio.volume = 1;

    if (exporting && typeof MediaRecorder !== "undefined") {
      try {
        if (!recAudioCtx) {
          recAudioCtx = new AudioContext();
          const src = recAudioCtx.createMediaElementSource(audio);
          recDest = recAudioCtx.createMediaStreamDestination();
          src.connect(recDest);
          src.connect(recAudioCtx.destination);
        }
        if (recAudioCtx.state === "suspended") await recAudioCtx.resume();
        recMime = pickMime();
        const vTracks = compCanvas!.captureStream(30).getVideoTracks();
        const aTracks = recDest ? recDest.stream.getAudioTracks() : [];
        const stream = new MediaStream([...vTracks, ...aTracks]);
        recChunks = [];
        recorder = new MediaRecorder(
          stream,
          recMime ? { mimeType: recMime, videoBitsPerSecond: 12_000_000 } : { videoBitsPerSecond: 12_000_000 },
        );
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recChunks.push(ev.data);
        };
        const outW = expW;
        const outH = expH;
        recorder.onstop = () => {
          const type = recMime || "video/webm";
          const ext = type.includes("mp4") ? "mp4" : "webm";
          const blob = new Blob(recChunks, { type });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `its-horrible-trailer-${outW}x${outH}.${ext}`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
          badge.textContent = `saved ${outW}×${outH}`;
          badge.classList.add("show");
          setTimeout(() => badge.classList.remove("show"), 3500);
        };
        recorder.start(250);
      } catch (err) {
        console.warn("Trailer recorder fallback:", err);
        exporting = false;
        host.setExportSize(null, null);
        document.body.classList.remove("trailer-export");
      }
    }

    host.setState({
      t: 0,
      playing: true,
      touched: false,
      yaw: 0,
      pitch: 0,
      zoom: 1,
      vYaw: 0,
      vPitch: 0,
      manualFrostAt: -1e9,
      dragging: false,
    });
    active = true;
    try {
      await audio.play();
    } catch {
      /* browser audio fallback if blocked */
    }
  }

  launcher.querySelector("#trailPlay")!.addEventListener("click", () => void start(null));
  launcher.querySelector("#trailRec916")!.addEventListener("click", () => void start({ w: 1080, h: 1920 }));
  launcher.querySelector("#trailRec45")!.addEventListener("click", () => void start({ w: 1080, h: 1350 }));

  function stopTrailer() {
    active = false;
    const audio = host.getAudio();
    audio.pause();
    audio.volume = 1;
    host.setState({ playing: false, dragging: false });
    finishRecording();
    if (exporting) {
      exporting = false;
      host.setExportSize(null, null);
      document.body.classList.remove("trailer-export");
    }
    document.body.classList.remove("trailer-on");
    launcher.classList.remove("hide");
  }

  function drawTouchCue(ctx: CanvasRenderingContext2D, w: number, h: number, dots: TouchDot[], caption: string, capAlpha: number) {
    ctx.clearRect(0, 0, w, h);
    const sc = Math.min(w, h) / 420;
    for (const d of dots) {
      const x = d.x * w;
      const y = d.y * h;
      if (d.ripple && d.ripple > 0 && d.ripple < 1) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, (14 + 34 * d.ripple) * sc, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(244,240,232,${(1 - d.ripple) * 0.65})`;
        ctx.lineWidth = 2.2 * sc;
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 16 * sc, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.78)";
      ctx.lineWidth = 2 * sc;
      ctx.stroke();

      if (d.hold && d.hold > 0) {
        ctx.beginPath();
        ctx.arc(x, y, 22 * sc, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(d.hold));
        ctx.strokeStyle = "rgba(180,220,255,0.92)";
        ctx.lineWidth = 3 * sc;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (caption && capAlpha > 0.01) {
      ctx.save();
      const fs = Math.max(15, Math.min(w * 0.042, 46));
      ctx.font = `400 ${fs.toFixed(1)}px ui-sans-serif, -apple-system, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = 14 * sc;
      ctx.fillStyle = `rgba(240,236,228,${(capAlpha * 0.92).toFixed(3)})`;
      ctx.fillText(caption, w * 0.5, h * 0.855);
      ctx.restore();
    }
  }

  function stepChoreography(dt: number): { dots: TouchDot[]; caption: string; capAlpha: number } {
    const audio = host.getAudio();
    // Act 1 mirrors actual audio time strictly so visuals + music stay 1:1
    if (clock < 41.2) {
      if (host.getPlaying() && !audio.paused && audio.currentTime > 0.02) {
        clock = Math.max(clock, audio.currentTime);
      } else {
        clock += dt;
      }
      if (clock >= DURATION && host.getPlaying()) {
        audio.pause();
        host.setState({ playing: false, touched: true, manualFrostAt: -1e9 });
      }
      return { dots: [], caption: "", capAlpha: 0 };
    }

    clock += dt;
    host.hideUI();

    // Soft underscore restart at Act 2 entrance
    if (!act2AudioStarted) {
      act2AudioStarted = true;
      baseDayShift = 0;
      audio.currentTime = 0;
      audio.volume = 0.52;
      void audio.play().catch(() => {});
    }

    // Fade music down over final 2.5s
    if (clock > TOTAL_DURATION - 2.5) {
      const k = clamp01((TOTAL_DURATION - clock) / 2.5);
      try { audio.volume = 0.52 * k; } catch {}
    }

    const dots: TouchDot[] = [];
    let caption = "";
    let targetAlpha = 0;

    // 41.2..42.6: Transition into interactive feature showcase
    if (clock < 42.6) {
      const p = (clock - 41.2) / 1.4;
      caption = "interactive controls";
      targetAlpha = Math.sin(clamp01(p) * Math.PI);
      host.setState({ yaw: 0, pitch: 0, zoom: 1, dragging: false });
    }
    // 42.6..46.8: Orbit look-around
    else if (clock < 46.8) {
      const p = (clock - 42.6) / 4.2;
      caption = "drag · look around";
      targetAlpha = Math.sin(clamp01(p) * Math.PI);
      if (p < 0.85) {
        const g = p / 0.85;
        const yaw = 0.34 * Math.sin(g * Math.PI * 2);
        const pitch = 0.11 * Math.sin(g * Math.PI * 2 + 0.7);
        host.setState({ yaw, pitch, zoom: 1, dragging: true });
        dots.push({ x: 0.5 - yaw * 0.45, y: 0.52 - pitch * 0.55 });
      } else {
        const back = ease((p - 0.85) / 0.15);
        host.setState({ yaw: lerp(0, 0, back), pitch: 0, dragging: false });
      }
    }
    // 46.8..51.4: Tap puddles & tap bench for manual bass pulse
    else if (clock < 51.4) {
      const p = (clock - 46.8) / 4.6;
      const wide = host.getW() / Math.max(1, host.getH()) > 0.7;
      const seatY = wide ? 0.59 : 0.55;
      const backY = wide ? 0.52 : 0.50;
      caption = clock < 48.9 ? "tap puddles" : "tap bench · trigger bass";
      targetAlpha = clamp01(Math.min(p * 6, (1 - p) * 6));
      host.setState({ yaw: 0, pitch: 0, zoom: 1, dragging: false });
      if (clock >= 47.3 && !didTap1) { didTap1 = true; host.tapAt(0.32, 0.74); }
      if (clock >= 48.2 && !didTap2) { didTap2 = true; host.tapAt(0.69, 0.70); }
      if (clock >= 49.2 && !didTap3) { didTap3 = true; host.tapAt(0.50, seatY); }
      if (clock >= 50.25 && !didTap4) { didTap4 = true; host.tapAt(0.46, backY); }
      for (const [tHit, rx, ry] of [
        [47.3, 0.32, 0.74],
        [48.2, 0.69, 0.70],
        [49.2, 0.50, seatY],
        [50.25, 0.46, backY],
      ] as const) {
        const age = clock - tHit;
        if (age >= -0.06 && age < 0.55) {
          dots.push({ x: rx, y: ry, ripple: clamp01(age / 0.55) });
        }
      }
    }
    // 51.4..55.2: Pinch zoom
    else if (clock < 55.2) {
      const p = (clock - 51.4) / 3.8;
      caption = "pinch · zoom";
      targetAlpha = clamp01(Math.min(p * 6, (1 - p) * 6));
      let zoom = 1;
      let spread = 0.08;
      if (p < 0.45) {
        const k = ease(p / 0.45);
        zoom = lerp(1.0, 1.72, k);
        spread = lerp(0.06, 0.22, k);
      } else if (p < 0.8) {
        const k = ease((p - 0.45) / 0.35);
        zoom = lerp(1.72, 0.85, k);
        spread = lerp(0.22, 0.05, k);
      } else {
        const k = ease((p - 0.8) / 0.2);
        zoom = lerp(0.85, 1.0, k);
        spread = lerp(0.05, 0.10, k);
      }
      host.setState({ zoom, yaw: 0, pitch: 0, dragging: true });
      if (p < 0.92) {
        dots.push({ x: 0.5 - spread, y: 0.52 - spread * 0.45 });
        dots.push({ x: 0.5 + spread, y: 0.52 + spread * 0.45 });
      }
    }
    // 55.2..59.8: 2-finger swipe time-of-day
    else if (clock < 59.8) {
      const p = (clock - 55.2) / 4.6;
      caption = "2-finger swipe · time of day";
      targetAlpha = clamp01(Math.min(p * 6, (1 - p) * 6));
      const sw = ease(clamp01(p / 0.92));
      host.setState({ zoom: 1, dayShift: baseDayShift + sw * 125, dragging: true });
      if (p < 0.92) {
        const cx = lerp(0.74, 0.26, sw);
        dots.push({ x: cx - 0.055, y: 0.35 });
        dots.push({ x: cx + 0.055, y: 0.35 });
      }
    }
    // 59.8..66.0: Hold to freeze + crystal showcase + closing
    else if (clock < TOTAL_DURATION) {
      const p = (clock - 59.8) / (TOTAL_DURATION - 59.8);
      if (clock < 64.2) {
        caption = "hold · freeze the street";
        targetAlpha = clamp01(Math.min((clock - 59.8) * 3, (64.2 - clock) * 2));
      } else {
        caption = "it's horrible";
        targetAlpha = clamp01((TOTAL_DURATION - clock) / 1.4) * clamp01((clock - 64.2) * 2.5);
      }
      const holdAge = clock - 59.95;
      if (holdAge >= 0 && holdAge < 0.55) {
        dots.push({ x: 0.36, y: 0.66, hold: holdAge / 0.52 });
      }
      if (clock >= 60.47 && !didFreeze) {
        didFreeze = true;
        host.triggerFreeze();
      }
      if (clock >= 60.6 && clock < 64.2) {
        const g = (clock - 60.6) / 3.6;
        const yaw = 0.22 * Math.sin(g * Math.PI);
        host.setState({ yaw, dragging: true });
        if (g < 0.85) dots.push({ x: 0.36 + yaw * 0.45, y: 0.66 });
      } else {
        host.setState({ yaw: 0, dragging: false });
      }
      void p;
    } else {
      stopTrailer();
    }

    if (caption !== lastCap) {
      lastCap = caption;
      capFade = 0;
    }
    capFade += (targetAlpha - capFade) * Math.min(1, dt * 10);
    return { dots, caption, capAlpha: capFade };
  }

  return {
    isActive: () => active,
    isExporting: () => exporting,
    beforeFrame: (dt: number) => {
      if (!active) return;
      const w = host.getW();
      const h = host.getH();
      if (overlay.width !== w || overlay.height !== h) {
        overlay.width = w;
        overlay.height = h;
      }
      const { dots, caption, capAlpha } = stepChoreography(dt);
      drawTouchCue(octx, w, h, dots, caption, capAlpha);
    },
    afterRender: () => {
      if (!active || !exporting || !compCtx) return;
      compCtx.drawImage(host.glCanvas, 0, 0, expW, expH);
      compCtx.drawImage(overlay, 0, 0, expW, expH);
      // Bake active Act 1 lyric text directly onto the exported video
      const ly = host.getLyric();
      if (ly && host.getPlaying()) {
        compCtx.save();
        compCtx.font = "400 44px ui-sans-serif, -apple-system, system-ui, sans-serif";
        compCtx.textAlign = "center";
        compCtx.textBaseline = "middle";
        compCtx.shadowColor = "rgba(0,0,0,0.72)";
        compCtx.shadowBlur = 14;
        compCtx.fillStyle = "rgba(240,236,228,0.92)";
        compCtx.fillText(ly.toLowerCase(), expW * 0.5, expH * 0.91);
        compCtx.restore();
      }
    },
  };
}
