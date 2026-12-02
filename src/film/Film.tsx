import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  DURATION,
  PLATES,
  energyAt,
  moodAt,
  moodFor,
  rainFor,
  shotAt,
  type Mood,
  type PlateId,
} from "./cut";
import { World } from "./world";

type Spot = {
  id: string;
  label: string;
  go?: PlateId;
  fx?: "shake" | "clock" | "dry";
};

type Ui = {
  scene: PlateId;
  playing: boolean;
  ended: boolean;
  lyric: string;
  mood: Mood;
  frost: boolean;
  showTitle: boolean;
  punchKey: string;
  hint: boolean;
  needsGesture: boolean;
};

const INITIAL: Ui = {
  scene: "wide",
  playing: false,
  ended: false,
  lyric: "",
  mood: "street",
  frost: false,
  showTitle: true,
  punchKey: "",
  hint: true,
  needsGesture: false,
};

function contain(w: number, h: number) {
  const iw = 1792;
  const ih = 1008;
  const scale = Math.max(w / iw, h / ih);
  const width = iw * scale;
  const height = ih * scale;
  return { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height };
}

function spotAt(scene: PlateId, nx: number, ny: number): Spot {
  if (scene === "wide") {
    if (nx > 0.36 && nx < 0.68 && ny > 0.46 && ny < 0.82) {
      return { id: "bench", label: "bench", go: "close", fx: "shake" };
    }
    if (
      (nx > 0.15 && nx < 0.32 && ny > 0.14 && ny < 0.62) ||
      (nx > 0.74 && nx < 0.94 && ny > 0.18 && ny < 0.52) ||
      (nx > 0.46 && nx < 0.64 && ny > 0.33 && ny < 0.47)
    ) {
      return { id: "lamp", label: "lamp", go: "angry" };
    }
    if ((nx < 0.14 || nx > 0.86) && ny > 0.08 && ny < 0.58) {
      return { id: "trees", label: "trees", go: "coat" };
    }
    if (ny > 0.56) return { id: "road", label: "road", go: "rain" };
    return { id: "sky", label: "sky", go: "frost" };
  }
  if (scene === "close") {
    if (ny < 0.26) return { id: "back", label: "street", go: "wide" };
    return { id: "wood", label: "wood", go: "wood", fx: "dry" };
  }
  if (scene === "wood") return { id: "hang", label: "hanging", go: "coat" };
  if (scene === "coat" || scene === "frost") return { id: "back", label: "street", go: "wide" };
  if (scene === "angry") {
    if (ny > 0.7) return { id: "back", label: "street", go: "wide" };
    return { id: "stay", label: "" };
  }
  if (scene === "rain") {
    if (ny < 0.4) return { id: "back", label: "street", go: "wide" };
    return { id: "asphalt", label: "asphalt", fx: "clock" };
  }
  return { id: "back", label: "street", go: "wide" };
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
  const plateRefs = useRef<Partial<Record<PlateId, HTMLImageElement | null>>>({});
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
    if (!film || !stage || !canvas || !audio || !clock || !progress || !track) return;

    const world = new World(canvas);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dead = false;
    let explore: PlateId = "wide";
    let playing = false;
    let ended = false;
    let useAudio = false;
    let needs = false;
    let discovered = false;
    let holdZero = false;
    let visualBase = 0;
    let visualOrigin = performance.now();
    let armUntil = 0;
    let primed = false;
    let token = 0;
    let lookX = 0;
    let lookY = 0;
    let goalX = 0;
    let goalY = 0;
    let clockUntil = 0;
    let titleUntil = performance.now() + 2800;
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
      if (useAudio && !audio.paused && !audio.ended) return audio.currentTime;
      return Math.min(span(), Math.max(0, visualBase + (performance.now() - visualOrigin) / 1000));
    };

    const publish = (next: Ui) => {
      if (dead) return;
      const key = [
        next.scene,
        next.playing ? "1" : "0",
        next.ended ? "1" : "0",
        next.lyric,
        next.mood,
        next.frost ? "1" : "0",
        next.showTitle ? "1" : "0",
        next.punchKey,
        next.hint ? "1" : "0",
        next.needsGesture ? "1" : "0",
      ].join("|");
      if (key === snap) return;
      snap = key;
      setUi(next);
    };

    const go = (my: number, fromStart: boolean) => {
      if (dead || my !== token) return;
      holdZero = false;
      armUntil = performance.now() + 900;
      primed = !fromStart;
      const at = fromStart ? 0 : audio.currentTime || 0;
      visualBase = at;
      visualOrigin = performance.now();
      playing = true;
      ended = false;
      titleUntil = 0;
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

    const startSong = () => {
      const my = ++token;
      const length = span();
      const fromStart = audio.ended || audio.currentTime < 0.08 || audio.currentTime >= length - 0.12;
      ended = false;
      playing = true;
      useAudio = false;
      titleUntil = 0;
      holdZero = fromStart;
      if (!fromStart) {
        go(my, false);
        return;
      }
      let started = false;
      const start = () => {
        if (started || dead || my !== token) return;
        if (audio.seeking) return;
        if (audio.currentTime > 0.25) return;
        started = true;
        audio.removeEventListener("seeked", start);
        go(my, true);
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
        go(my, true);
      }, 420);
    };

    const pauseSong = () => {
      token += 1;
      playing = false;
      holdZero = false;
      useAudio = false;
      audio.pause();
    };

    const finish = () => {
      if (!playing) return;
      playing = false;
      ended = true;
      holdZero = false;
      useAudio = false;
      audio.pause();
      if (explore === "wide") titleUntil = performance.now() + 3200;
    };

    const onEnded = () => {
      if (dead) return;
      finish();
    };
    audio.addEventListener("ended", onEnded);

    const local = (e: ReactPointerEvent<HTMLDivElement>) => {
      const rect = stage.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const norm = (x: number, y: number) => {
      const box = contain(stage.clientWidth, stage.clientHeight);
      return { nx: (x - box.x) / box.w, ny: (y - box.y) / box.h };
    };

    const strike = (x: number, y: number) => {
      world.burst(x, y);
      const word =
        (shotAt(songTime()).lyric ?? "horrible").split(/[^a-z]+/i).filter(Boolean).pop() || "horrible";
      world.shatter(word.toLowerCase(), x, y);
    };

    const applySpot = (spot: Spot, x: number, y: number, dragged: boolean) => {
      titleUntil = 0;
      if (spot.go && spot.go !== explore) {
        explore = spot.go;
        discovered = true;
      }
      if (spot.fx === "shake") {
        if (!reduce) {
          film.dataset.shake = "1";
          window.clearTimeout(shakeTimer);
          shakeTimer = window.setTimeout(() => {
            film.dataset.shake = "0";
          }, 460);
        }
        world.shatter("horrible", x, y);
      } else if (spot.fx === "clock") {
        clockUntil = performance.now() + 4600;
        world.shatter("time", x, y);
        world.ripple(x, y);
      } else if (spot.fx === "dry") {
        world.shatter("dry", x, y);
      }
      if (dragged && (spot.id === "road" || spot.id === "asphalt")) {
        clockUntil = performance.now() + 4600;
        discovered = true;
      }
    };

    const placeMarks = (t: number, showClock: boolean) => {
      const box = contain(stage.clientWidth, stage.clientHeight);
      clock.style.left = `${box.x + box.w * 0.5}px`;
      clock.style.top = `${box.y + box.h * 0.78}px`;
      clock.style.opacity = showClock ? "0.82" : "0";
      if (minRef.current) minRef.current.style.transform = `rotate(${t * 52}deg)`;
      if (hourRef.current) hourRef.current.style.transform = `rotate(${-t * 14}deg)`;
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const length = span();
      const t = playing ? songTime() : 0;
      if (playing && t < 1) primed = true;
      if (playing && primed && !holdZero && now > armUntil && (audio.ended || t >= length - 0.05)) finish();

      const shot = shotAt(Math.min(t, Math.max(0, DURATION - 0.01)));
      const level = playing ? energyAt(Math.min(t, DURATION)) : 0;
      const shown: PlateId = playing ? "wide" : explore;
      const mood = playing ? moodAt(shot) : moodFor(explore);
      const frost = playing ? Boolean(shot.frost) : explore === "frost";
      const baseRain = playing ? shot.rain : rainFor(explore);
      const rain = playing ? baseRain * (0.78 + level * 0.4) : baseRain;
      let lyric = "";
      let punchKey = "";
      const showClock = now < clockUntil || (playing && Boolean(shot.clock));
      const showTitle = !playing && shown === "wide" && now < titleUntil;

      if (playing) {
        lyric = shot.lyric ?? "";
        if (shot.hit && t - shot.t0 < 0.7) punchKey = shot.id;
        if (showTitle) lyric = "";
      }

      lookX += (goalX - lookX) * (reduce ? 1 : 0.06);
      lookY += (goalY - lookY) * (reduce ? 1 : 0.06);
      for (const plate of PLATES) {
        const node = plateRefs.current[plate.id];
        if (node) node.style.transform = "scale(1.02)";
      }

      const driftX = playing && !reduce ? Math.sin(now / 6400) * 0.18 : 0;
      const driftY = playing && !reduce ? Math.cos(now / 8200) * 0.08 : 0;
      world.look(lookX + driftX, lookY + driftY);
      world.frame(dt, { rain, frost: frost ? 1 : 0, reduce });
      placeMarks(playing ? t : audio.currentTime || 0, showClock && !showTitle);

      let ratio = 0;
      if (holdZero) ratio = 0;
      else if (playing) ratio = Math.min(1, Math.max(0, t / length));
      else if (ended) ratio = 1;
      else if (audio.currentTime > 0) ratio = Math.min(1, audio.currentTime / length);
      progress.style.transform = `scaleX(${ratio})`;
      track.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));

      publish({
        scene: shown,
        playing,
        ended,
        lyric,
        mood,
        frost,
        showTitle,
        punchKey,
        hint: !playing && !discovered && !showTitle,
        needsGesture: needs && playing,
      });
      raf = requestAnimationFrame(frame);
    };

    api.current.down = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const point = local(e);
      if (playing) {
        strike(point.x, point.y);
        return;
      }
      const { nx, ny } = norm(point.x, point.y);
      const spot = spotAt(explore, nx, ny);
      drag = { x: point.x, y: point.y, ox: point.x, oy: point.y, moved: false, spot };
      if (spot.id === "road" || spot.id === "asphalt") {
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
      if (playing || !drag) return;
      if (Math.hypot(point.x - drag.ox, point.y - drag.oy) > 12) drag.moved = true;
      if ((drag.spot.id === "road" || drag.spot.id === "asphalt") && drag.moved) {
        world.crackTo(point.x, point.y, false);
      }
      drag.x = point.x;
      drag.y = point.y;
    };

    api.current.up = (e) => {
      const point = local(e);
      world.endStroke();
      if (playing || !drag) {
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
      if (playing) pauseSong();
      else startSong();
    };

    api.current.seek = (ratio) => {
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
      const atEnd = visualBase >= length - 0.08;
      if (atEnd && playing) finish();
      else ended = false;
    };

    raf = requestAnimationFrame(frame);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(shakeTimer);
      observer.disconnect();
      audio.removeEventListener("ended", onEnded);
      audio.pause();
      world.dispose();
    };
  }, []);

  const icon = ui.playing ? "pause" : ui.ended ? "replay" : "play";

  return (
    <main
      ref={filmRef}
      className="film"
      data-title={ui.showTitle ? "1" : "0"}
      data-frost={ui.frost ? "1" : "0"}
      data-mood={ui.mood}
      data-playing={ui.playing ? "1" : "0"}
    >
      <div className="wash" style={{ backgroundImage: `url(${PLATES.find((plate) => plate.id === ui.scene)?.src ?? PLATES[0].src})` }} />
      <div
        ref={stageRef}
        className="stage"
        onPointerDown={(e) => api.current.down(e)}
        onPointerMove={(e) => api.current.move(e)}
        onPointerUp={(e) => api.current.up(e)}
        onPointerCancel={(e) => api.current.up(e)}
        onPointerLeave={() => api.current.leave()}
      >
        {PLATES.map((plate) => (
          <img
            key={plate.id}
            ref={(node) => {
              plateRefs.current[plate.id] = node;
            }}
            src={plate.src}
            alt=""
            draggable={false}
            className={ui.scene === plate.id ? "plate on" : "plate"}
          />
        ))}
        <canvas ref={canvasRef} className="weather" />
        <div className="frostveil" />
        <div className="vignette" />
        <svg ref={clockRef} className="clock" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" strokeWidth="1.4" />
          <line ref={hourRef} x1="50" y1="50" x2="50" y2="30" strokeWidth="2.2" />
          <line ref={minRef} x1="50" y1="52" x2="50" y2="16" strokeWidth="1.3" />
        </svg>
      </div>
      <div className="grain" aria-hidden="true" />
      <p className="brand">It's Horrible</p>
      <div className="titlebox">
        <h1 className="title">
          It's
          <br />
          <em>horrible</em>
        </h1>
      </div>
      {ui.lyric ? (
        <p key={ui.lyric} className="lyric" aria-live="polite">
          {lyricNodes(ui.lyric)}
        </p>
      ) : null}
      {ui.punchKey ? (
        <p key={ui.punchKey} className="punch" aria-hidden="true">
          horrible
        </p>
      ) : null}
      {ui.hint ? <p className="hint">The bench. The lamps. The road.</p> : null}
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
        data-on={ui.playing ? "true" : "false"}
        data-icon={icon}
        aria-label={ui.playing ? "Pause the song" : ui.ended ? "Replay the song" : "Play the song"}
        aria-pressed={ui.playing}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => api.current.toggle()}
      >
        {ui.playing ? (
          <Pause strokeWidth={1.75} fill="currentColor" />
        ) : ui.ended ? (
          <RotateCcw strokeWidth={1.75} />
        ) : (
          <Play strokeWidth={1.75} fill="currentColor" />
        )}
      </button>
      <audio ref={audioRef} className="audio" src="/media/its-horrible.mp3" preload="auto" />
    </main>
  );
}
