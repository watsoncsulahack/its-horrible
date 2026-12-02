import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { DURATION, energyAt, shotAt, smooth } from "./cut";
import { World } from "./world";

type Spot = {
  id: string;
  fx?: "shake" | "clock" | "lamp" | "frost";
};

type Ui = {
  cut: boolean;
  playing: boolean;
  ended: boolean;
  lyric: string;
  lyricKey: string;
  hint: boolean;
  needsGesture: boolean;
};

const INITIAL: Ui = {
  cut: false,
  playing: false,
  ended: false,
  lyric: "",
  lyricKey: "",
  hint: true,
  needsGesture: false,
};

function cover(w: number, h: number) {
  const iw = 1792;
  const ih = 1008;
  const scale = Math.max(w / iw, h / ih);
  const width = iw * scale;
  const height = ih * scale;
  return { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height };
}

function spotAt(nx: number, ny: number): Spot {
  if (nx > 0.34 && nx < 0.7 && ny > 0.4 && ny < 0.8) return { id: "bench", fx: "shake" };
  if (
    (nx > 0.1 && nx < 0.34 && ny > 0.1 && ny < 0.58) ||
    (nx > 0.68 && nx < 0.94 && ny > 0.12 && ny < 0.56)
  ) {
    return { id: "lamp", fx: "lamp" };
  }
  if (ny < 0.22) return { id: "sky", fx: "frost" };
  if (ny > 0.58) return { id: "road" };
  return { id: "street" };
}

function lyricNodes(line: string) {
  const parts = line.split(/(horrible)/i);
  return parts.map((part, i) =>
    part.toLowerCase() === "horrible" ? <em key={i}>{part}</em> : <span key={i}>{part}</span>,
  );
}

export function Film() {
  const [ui, setUi] = useState<Ui>(INITIAL);
  const filmRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const clockRef = useRef<SVGSVGElement>(null);
  const hourRef = useRef<SVGLineElement>(null);
  const minRef = useRef<SVGLineElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<HTMLImageElement>(null);
  const api = useRef({
    down: (_e: ReactPointerEvent<HTMLDivElement>) => {},
    move: (_e: ReactPointerEvent<HTMLDivElement>) => {},
    up: (_e: ReactPointerEvent<HTMLDivElement>) => {},
    leave: () => {},
    toggle: () => {},
    seek: (_ratio: number) => {},
  });

  useEffect(() => {
    const film = filmRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    const clock = clockRef.current;
    const progress = progressRef.current;
    const track = trackRef.current;
    const plate = plateRef.current;
    if (!film || !stage || !canvas || !audio || !clock || !progress || !track || !plate) return;

    const world = new World(canvas);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dead = false;
    let directed = false;
    let playing = false;
    let ended = false;
    let useAudio = false;
    let needs = false;
    let discovered = false;
    let touched = false;
    let holdZero = false;
    let visualBase = 0;
    let visualOrigin = performance.now();
    let frozen = 0;
    let armUntil = 0;
    let primed = false;
    let token = 0;
    let lookX = 0;
    let lookY = 0;
    let goalX = 0;
    let goalY = 0;
    let camS = 1.04;
    let camX = 0;
    let camY = 0;
    let clockUntil = 0;
    let frostUntil = 0;
    let lampTimer = 0;
    let last = performance.now();
    let snap = "";
    let raf = 0;
    let shakeTimer = 0;
    let drag: { x: number; y: number; ox: number; oy: number; moved: boolean; spot: Spot } | null = null;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      world.resize(rect.width, rect.height);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    const span = () => {
      const d = audio.duration;
      return Number.isFinite(d) && d > 1 ? d : DURATION;
    };

    const songTime = () => {
      if (!playing) return frozen;
      if (useAudio && !audio.paused && !audio.ended) return audio.currentTime;
      return Math.min(span(), Math.max(0, visualBase + (performance.now() - visualOrigin) / 1000));
    };

    const publish = (next: Ui) => {
      if (dead) return;
      const key = [
        next.cut ? "1" : "0",
        next.playing ? "1" : "0",
        next.ended ? "1" : "0",
        next.lyricKey,
        next.lyric,
        next.hint ? "1" : "0",
        next.needsGesture ? "1" : "0",
      ].join("|");
      if (key === snap) return;
      snap = key;
      setUi(next);
    };

    const go = (my: number, at: number) => {
      if (dead || my !== token) return;
      holdZero = false;
      armUntil = performance.now() + 900;
      primed = at > 0.2;
      visualBase = at;
      visualOrigin = performance.now();
      frozen = at;
      playing = true;
      ended = false;
      try {
        if (Math.abs((audio.currentTime || 0) - at) > 0.35) audio.currentTime = at;
      } catch {
        /* metadata still loading */
      }
      const pending = audio.play();
      pending
        ?.then(() => {
          if (dead || my !== token) return;
          useAudio = true;
          needs = false;
        })
        .catch(() => {
          if (dead || my !== token) return;
          useAudio = false;
          needs = true;
        });
    };

    const startSong = (asCut: boolean) => {
      const my = ++token;
      const length = span();
      const heard = Math.max(songTime(), audio.currentTime || 0);
      const fromStart = audio.ended || heard < 0.08 || heard >= length - 0.12;
      ended = false;
      playing = true;
      directed = asCut;
      useAudio = false;
      holdZero = fromStart;
      if (!fromStart) {
        go(my, heard);
        return;
      }
      visualBase = 0;
      visualOrigin = performance.now();
      frozen = 0;
      let started = false;
      const start = () => {
        if (started || dead || my !== token) return;
        if (audio.seeking) return;
        if (audio.currentTime > 0.25) return;
        started = true;
        audio.removeEventListener("seeked", start);
        go(my, 0);
      };
      audio.addEventListener("seeked", start);
      try {
        audio.currentTime = 0;
      } catch {
        /* metadata still loading */
      }
      start();
      window.setTimeout(() => {
        if (started || dead || my !== token) return;
        started = true;
        audio.removeEventListener("seeked", start);
        try {
          if (audio.currentTime > 0.25) audio.currentTime = 0;
        } catch {
          /* ignore */
        }
        go(my, 0);
      }, 420);
    };

    const pauseSong = () => {
      frozen = songTime();
      token += 1;
      playing = false;
      holdZero = false;
      useAudio = false;
      audio.pause();
    };

    const finish = () => {
      if (!playing) return;
      frozen = span();
      playing = false;
      ended = true;
      directed = false;
      holdZero = false;
      useAudio = false;
      audio.pause();
    };

    const onEnded = () => {
      if (dead) return;
      finish();
    };
    audio.addEventListener("ended", onEnded);

    const idle = window.setTimeout(() => {
      if (dead || touched || playing) return;
      startSong(true);
    }, 2200);

    const local = (e: ReactPointerEvent<HTMLDivElement>) => {
      const rect = stage.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const norm = (x: number, y: number) => {
      const box = cover(stage.clientWidth, stage.clientHeight);
      return { nx: (x - box.x) / box.w, ny: (y - box.y) / box.h };
    };

    const applySpot = (spot: Spot, x: number, y: number, dragged: boolean) => {
      if (spot.fx === "shake") {
        discovered = true;
        if (!reduce) {
          film.dataset.shake = "1";
          window.clearTimeout(shakeTimer);
          shakeTimer = window.setTimeout(() => {
            film.dataset.shake = "0";
          }, 420);
        }
        world.shatter("horrible", x, y);
        world.burst(x, y);
      } else if (spot.fx === "lamp") {
        discovered = true;
        film.dataset.lamp = "1";
        window.clearTimeout(lampTimer);
        lampTimer = window.setTimeout(() => {
          film.dataset.lamp = "0";
        }, 2200);
        world.burst(x, y);
      } else if (spot.fx === "frost") {
        frostUntil = performance.now() + 3200;
        world.burst(x, y);
      } else if (spot.fx === "clock") {
        clockUntil = performance.now() + 4600;
        world.shatter("time", x, y);
        world.ripple(x, y);
      }
      if (dragged && spot.id === "road") {
        clockUntil = performance.now() + 4200;
        discovered = true;
      }
    };

    const placeMarks = (t: number, showClock: boolean) => {
      const box = cover(stage.clientWidth, stage.clientHeight);
      clock.style.left = `${box.x + box.w * 0.5}px`;
      clock.style.top = `${box.y + box.h * 0.62}px`;
      clock.classList.toggle("on", showClock);
      if (minRef.current) minRef.current.style.transform = `rotate(${t * 48}deg)`;
      if (hourRef.current) hourRef.current.style.transform = `rotate(${-t * 12}deg)`;
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const length = span();
      const t = songTime();
      if (playing && t < 1) primed = true;
      if (playing && primed && !holdZero && now > armUntil && (audio.ended || t >= length - 0.05)) finish();

      const shot = shotAt(Math.min(Math.max(0, t), DURATION - 0.01));
      const level = playing || directed ? energyAt(Math.min(t, DURATION)) : 0;
      const frost = directed ? Boolean(shot.frost) : now < frostUntil;
      const baseRain = directed ? shot.rain : frost ? 0.14 : 0.5;
      const rain = playing || directed ? baseRain * (0.82 + level * 0.28) : baseRain;

      if (directed && !reduce) {
        const spanShot = Math.max(0.001, shot.t1 - shot.t0);
        const u = smooth((t - shot.t0) / spanShot);
        camS = shot.s0 + (shot.s1 - shot.s0) * u;
        camX = shot.x0 + (shot.x1 - shot.x0) * u;
        camY = shot.y0 + (shot.y1 - shot.y0) * u;
      } else {
        const a = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
        const restS = 1.045;
        const restX = reduce ? 0 : lookX * -2.4;
        const restY = reduce ? 0 : lookY * -1.3;
        camS += (restS - camS) * a;
        camX += (restX - camX) * a;
        camY += (restY - camY) * a;
      }
      plate.style.transform = `translate3d(${camX}%, ${camY}%, 0) scale(${camS})`;

      if (!directed) {
        lookX += (goalX - lookX) * (reduce ? 1 : 0.08);
        lookY += (goalY - lookY) * (reduce ? 1 : 0.08);
        world.look(lookX, lookY);
      } else {
        const driftX = reduce ? 0 : Math.sin(now / 7000) * 0.12;
        const driftY = reduce ? 0 : Math.cos(now / 9000) * 0.06;
        world.look(driftX, driftY);
      }

      world.frame(dt, { rain, frost: frost ? 1 : 0, reduce });
      const showClock = now < clockUntil || (directed && Boolean(shot.clock));
      placeMarks(t, showClock);

      let ratio = 0;
      if (holdZero) ratio = 0;
      else if (playing || directed || ended) ratio = Math.min(1, Math.max(0, t / length));
      else if (audio.currentTime > 0) ratio = Math.min(1, audio.currentTime / length);
      progress.style.transform = `scaleX(${ratio})`;
      track.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));

      film.dataset.cut = directed ? "1" : "0";
      film.dataset.frost = frost ? "1" : "0";
      film.dataset.playing = playing ? "1" : "0";

      const lyric = playing ? (shot.lyric ?? "") : "";
      publish({
        cut: directed,
        playing,
        ended,
        lyric,
        lyricKey: playing ? shot.id : "",
        hint: !touched && !playing,
        needsGesture: needs && playing,
      });
      raf = requestAnimationFrame(frame);
    };

    api.current.down = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      touched = true;
      const point = local(e);
      if (directed) {
        directed = false;
        if (!playing) startSong(false);
        return;
      }
      if (!playing) startSong(false);
      const { nx, ny } = norm(point.x, point.y);
      const spot = spotAt(nx, ny);
      drag = { x: point.x, y: point.y, ox: point.x, oy: point.y, moved: false, spot };
      world.part(point.x, point.y, 1.05);
      if (spot.id === "road") {
        try {
          stage.setPointerCapture(e.pointerId);
        } catch {
          /* synthetic */
        }
        world.crackTo(point.x, point.y, true);
      }
    };

    api.current.move = (e) => {
      const point = local(e);
      const halfW = stage.clientWidth / 2 || 1;
      const halfH = stage.clientHeight / 2 || 1;
      goalX = (point.x - halfW) / halfW;
      goalY = (point.y - halfH) / halfH;
      if (directed) return;
      world.part(point.x, point.y, drag ? 0.95 : 0.42);
      if (!drag) return;
      if (Math.hypot(point.x - drag.ox, point.y - drag.oy) > 10) drag.moved = true;
      if (drag.spot.id === "road" && drag.moved) world.crackTo(point.x, point.y, false);
      drag.x = point.x;
      drag.y = point.y;
    };

    api.current.up = (e) => {
      const point = local(e);
      world.endStroke();
      if (directed || !drag) {
        drag = null;
        return;
      }
      applySpot(drag.spot, point.x, point.y, drag.moved);
      drag = null;
    };

    api.current.leave = () => {
      if (drag) return;
      goalX = 0;
      goalY = 0;
    };

    api.current.toggle = () => {
      touched = true;
      const audible = useAudio && !audio.paused;
      if (playing && directed && audible) pauseSong();
      else if (playing && audible) directed = true;
      else startSong(true);
    };

    api.current.seek = (ratio) => {
      touched = true;
      const length = span();
      const next = Math.min(Math.max(0, ratio), 1) * length;
      holdZero = false;
      try {
        audio.currentTime = next;
      } catch {
        /* metadata not in yet */
      }
      visualBase = Number.isFinite(audio.currentTime) ? audio.currentTime : next;
      visualOrigin = performance.now();
      frozen = visualBase;
      const atEnd = visualBase >= length - 0.08;
      if (atEnd && playing) finish();
      else ended = false;
    };

    raf = requestAnimationFrame(frame);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(idle);
      window.clearTimeout(shakeTimer);
      window.clearTimeout(lampTimer);
      observer.disconnect();
      audio.removeEventListener("ended", onEnded);
      audio.pause();
      world.dispose();
    };
  }, []);

  const icon = ui.cut && ui.playing ? "pause" : ui.ended ? "replay" : "play";

  return (
    <main ref={filmRef} className="film" data-playing={ui.playing ? "1" : "0"} data-cut={ui.cut ? "1" : "0"}>
      <div className="wash" style={{ backgroundImage: "url(/scenes/wide.jpg)" }} />
      <div
        ref={stageRef}
        className="stage"
        onPointerDown={(e) => api.current.down(e)}
        onPointerMove={(e) => api.current.move(e)}
        onPointerUp={(e) => api.current.up(e)}
        onPointerCancel={(e) => api.current.up(e)}
        onPointerLeave={() => api.current.leave()}
      >
        <img ref={plateRef} src="/scenes/wide.jpg" alt="" draggable={false} className="plate on" />
        <canvas ref={canvasRef} className="weather" />
        <div className="lamps" />
        <div className="frostveil" />
        <div className="vignette" />
        <svg ref={clockRef} className="clock" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" strokeWidth="1.1" />
          <line ref={hourRef} x1="50" y1="50" x2="50" y2="30" strokeWidth="2" />
          <line ref={minRef} x1="50" y1="52" x2="50" y2="16" strokeWidth="1.1" />
        </svg>
      </div>
      <p className="brand">It's horrible</p>
      {ui.lyric ? (
        <p key={ui.lyricKey} className={ui.lyric === "horrible" ? "lyric hook" : "lyric"} aria-live="polite">
          {lyricNodes(ui.lyric)}
        </p>
      ) : null}
      {ui.hint ? <p className="hint">Touch the street.</p> : null}
      {ui.needsGesture ? <p className="hear">Tap play to hear it</p> : null}
      <div
        ref={trackRef}
        className="progress-track"
        role="slider"
        aria-label="Song position"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          api.current.seek((e.clientX - rect.left) / rect.width);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          api.current.seek((e.clientX - rect.left) / rect.width);
        }}
      >
        <div ref={progressRef} className="progress" />
      </div>
      <button
        type="button"
        className="play"
        data-on={ui.cut && ui.playing ? "true" : "false"}
        data-icon={icon}
        aria-label={
          ui.cut && ui.playing ? "Pause the video" : ui.ended ? "Replay the video" : "Play the video"
        }
        aria-pressed={ui.cut && ui.playing}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => api.current.toggle()}
      >
        {icon === "pause" ? (
          <Pause strokeWidth={1.75} fill="currentColor" />
        ) : icon === "replay" ? (
          <RotateCcw strokeWidth={1.75} />
        ) : (
          <Play strokeWidth={1.75} fill="currentColor" />
        )}
      </button>
      <audio ref={audioRef} className="audio" src="/media/its-horrible.mp3" preload="auto" />
    </main>
  );
}
