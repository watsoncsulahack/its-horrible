import { DURATION } from "../../src/film/cut";

export type TrailerHost = {
  getW: () => number;
  getH: () => number;
  getAudio: () => HTMLAudioElement;
  glCanvas: HTMLCanvasElement;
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
  renderFrame: (dt: number) => void;
  tapAt: (normX: number, normY: number) => void;
  triggerFreeze: () => void;
  hideUI: () => void;
};

type TouchDot = { x: number; y: number; hold?: number; ripple?: number };

const TOTAL_DURATION = 66.0;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (u: number) => {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/**
 * Two-act Trailer controller activated via `?trailer=1`:
 *   Act 1 (0..41.2s): Uninterrupted song + director camera + lyrics + bass drops.
 *   Act 2 (41.2..66.0s): Choreographed showcase of every interactive gesture with clean 2D touch cues.
 * Provides live browser playback (`Play Trailer`), direct pre-rendered MP4 downloads (`5:4`, `16:9`, `9:16`),
 * and deterministic frame-stepping (`window.__trailerCapture`) for headless MP4 baking.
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
        <button id="trailPlay" type="button">Play Trailer</button>
        <a class="trail-dl" href="/trailer-5x4.mp4" download="its-horrible-trailer-5x4.mp4">Download 5:4 MP4 (900×720)</a>
        <a class="trail-dl" href="/trailer-16x9.mp4" download="its-horrible-trailer-16x9.mp4">Download 16:9 MP4 (1280×720)</a>
        <a class="trail-dl" href="/trailer-9x16.mp4" download="its-horrible-trailer-9x16.mp4">Download 9:16 MP4 (720×1280 · Shorts)</a>
      </div>
    </div>
  `;
  document.body.appendChild(launcher);

  let active = false;
  let capturing = new URLSearchParams(location.search).has("capture");
  let capW = 1920;
  let capH = 1080;
  let compCanvas: HTMLCanvasElement | null = null;
  let compCtx: CanvasRenderingContext2D | null = null;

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

  function resetTimeline() {
    clock = 0;
    act2AudioStarted = false;
    didTap1 = didTap2 = didTap3 = didTap4 = didFreeze = false;
    baseDayShift = 0;
    lastCap = "";
    capFade = 0;
  }

  async function startLive() {
    resetTimeline();
    capturing = false;
    document.body.classList.add("trailer-on");
    launcher.classList.add("hide");
    host.hideUI();
    host.setExportSize(null, null);

    const audio = host.getAudio();
    audio.pause();
    audio.currentTime = 0;
    audio.volume = 1;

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
      /* continue silently if autoplay blocked */
    }
  }

  function stopTrailer() {
    active = false;
    const audio = host.getAudio();
    audio.pause();
    audio.volume = 1;
    host.setState({ playing: false, dragging: false });
    if (!capturing) {
      document.body.classList.remove("trailer-on");
      launcher.classList.remove("hide");
    }
  }

  launcher.querySelector("#trailPlay")!.addEventListener("click", () => void startLive());

  function drawTouchCue(ctx: CanvasRenderingContext2D, w: number, h: number, dots: TouchDot[], caption: string, capAlpha: number) {
    ctx.clearRect(0, 0, w, h);
    const minDim = Math.min(w, h);
    const sc = minDim / 420;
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
      const fs = Math.max(15, Math.min(minDim * 0.044, 48));
      ctx.font = `400 ${fs.toFixed(1)}px ui-sans-serif, -apple-system, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = 14 * sc;
      ctx.fillStyle = `rgba(240,236,228,${(capAlpha * 0.92).toFixed(3)})`;
      ctx.fillText(caption, w * 0.5, h * 0.875, w * 0.90);
      ctx.restore();
    }
  }

  function stepChoreography(dt: number): { dots: TouchDot[]; caption: string; capAlpha: number } {
    const audio = host.getAudio();
    if (clock < 41.2) {
      if (!capturing && host.getPlaying() && !audio.paused && audio.currentTime > 0.02) {
        clock = Math.max(clock, audio.currentTime);
      } else {
        clock += dt;
      }
      if (clock >= DURATION && host.getPlaying()) {
        if (!capturing) audio.pause();
        host.setState({ playing: false, touched: true, manualFrostAt: -1e9 });
      }
      return { dots: [], caption: "", capAlpha: 0 };
    }

    clock += dt;
    host.hideUI();

    if (!act2AudioStarted) {
      act2AudioStarted = true;
      baseDayShift = 0;
      if (!capturing) {
        audio.currentTime = 0;
        audio.volume = 0.52;
        void audio.play().catch(() => {});
      }
    }

    if (!capturing && clock > TOTAL_DURATION - 2.5) {
      const k = clamp01((TOTAL_DURATION - clock) / 2.5);
      try { audio.volume = 0.52 * k; } catch {}
    }

    const aspect = host.getW() / Math.max(1, host.getH());
    const land = aspect > 1.0;
    const seatY = land ? 0.64 : aspect > 0.7 ? 0.59 : 0.55;
    const backY = land ? 0.55 : aspect > 0.7 ? 0.52 : 0.49;
    const pud1: [number, number] = land ? [0.30, 0.84] : [0.32, 0.74];
    const pud2: [number, number] = land ? [0.70, 0.80] : [0.69, 0.70];

    const dots: TouchDot[] = [];
    let caption = "";
    let targetAlpha = 0;

    if (clock < 42.6) {
      const p = (clock - 41.2) / 1.4;
      caption = "interactive controls";
      targetAlpha = Math.sin(clamp01(p) * Math.PI);
      host.setState({ yaw: 0, pitch: 0, zoom: 1, dragging: false });
    } else if (clock < 46.8) {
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
        host.setState({ yaw: 0, pitch: 0, dragging: false });
      }
    } else if (clock < 51.4) {
      const p = (clock - 46.8) / 4.6;
      caption = clock < 48.9 ? "tap puddles" : "tap bench · trigger bass";
      targetAlpha = clamp01(Math.min(p * 6, (1 - p) * 6));
      host.setState({ yaw: 0, pitch: 0, zoom: 1, dragging: false });
      if (clock >= 47.3 && !didTap1) { didTap1 = true; host.tapAt(pud1[0], pud1[1]); }
      if (clock >= 48.2 && !didTap2) { didTap2 = true; host.tapAt(pud2[0], pud2[1]); }
      if (clock >= 49.2 && !didTap3) { didTap3 = true; host.tapAt(0.50, seatY); }
      if (clock >= 50.25 && !didTap4) { didTap4 = true; host.tapAt(0.47, backY); }
      for (const [tHit, rx, ry] of [
        [47.3, pud1[0], pud1[1]],
        [48.2, pud2[0], pud2[1]],
        [49.2, 0.50, seatY],
        [50.25, 0.47, backY],
      ] as const) {
        const age = clock - tHit;
        if (age >= -0.06 && age < 0.55) {
          dots.push({ x: rx, y: ry, ripple: clamp01(age / 0.55) });
        }
      }
    } else if (clock < 55.2) {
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
    } else if (clock < 59.8) {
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
    } else if (clock < TOTAL_DURATION) {
      if (clock < 64.2) {
        caption = "hold · freeze the street";
        targetAlpha = clamp01(Math.min((clock - 59.8) * 3, (64.2 - clock) * 2));
      } else {
        caption = "it's horrible";
        targetAlpha = clamp01((TOTAL_DURATION - clock) / 1.4) * clamp01((clock - 64.2) * 2.5);
      }
      const holdAge = clock - 59.95;
      if (holdAge >= 0 && holdAge < 0.55) {
        dots.push({ x: 0.36, y: 0.68, hold: holdAge / 0.52 });
      }
      if (clock >= 60.47 && !didFreeze) {
        didFreeze = true;
        host.triggerFreeze();
      }
      if (clock >= 60.6 && clock < 64.2) {
        const g = (clock - 60.6) / 3.6;
        const yaw = 0.22 * Math.sin(g * Math.PI);
        host.setState({ yaw, dragging: true });
        if (g < 0.85) dots.push({ x: 0.36 + yaw * 0.45, y: 0.68 });
      } else {
        host.setState({ yaw: 0, dragging: false });
      }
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

  // Deterministic headless capture API used to bake trailer-*.mp4 assets
  (window as any).__trailerCapture = {
    start: (w: number, h: number) => {
      resetTimeline();
      capturing = true;
      capW = w;
      capH = h;
      document.body.classList.add("trailer-on", "trailer-export");
      launcher.classList.add("hide");
      host.hideUI();
      host.setExportSize(w, h);
      compCanvas = document.createElement("canvas");
      compCanvas.width = w;
      compCanvas.height = h;
      compCtx = compCanvas.getContext("2d")!;
      host.setState({
        t: 0,
        playing: true,
        touched: false,
        yaw: 0,
        pitch: 0,
        zoom: 1,
        vYaw: 0,
        vPitch: 0,
        dayShift: 0,
        manualFrostAt: -1e9,
        dragging: false,
      });
      active = true;
    },
    step: (dt: number) => {
      host.renderFrame(dt);
      return compCanvas!.toDataURL("image/jpeg", 0.93).split(",")[1];
    },
  };

  return {
    isActive: () => active,
    isCapturing: () => capturing,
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
      if (!active || !capturing || !compCtx) return;
      compCtx.drawImage(host.glCanvas, 0, 0, capW, capH);
      compCtx.drawImage(overlay, 0, 0, capW, capH);
      const ly = host.getLyric();
      if (ly && host.getPlaying()) {
        compCtx.save();
        const fs = Math.max(22, Math.round(Math.min(capW, capH) * 0.044));
        compCtx.font = `400 ${fs}px ui-sans-serif, -apple-system, system-ui, sans-serif`;
        compCtx.textAlign = "center";
        compCtx.textBaseline = "middle";
        compCtx.shadowColor = "rgba(0,0,0,0.72)";
        compCtx.shadowBlur = 14;
        compCtx.fillStyle = "rgba(240,236,228,0.92)";
        compCtx.fillText(ly.toLowerCase(), capW * 0.5, capH * 0.90, capW * 0.90);
        compCtx.restore();
      }
    },
  };
}
