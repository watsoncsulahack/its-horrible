export const DURATION = 40.92;

export const PLATES = [
  { id: "wide", src: "/scenes/wide.jpg" },
  { id: "close", src: "/scenes/close.jpg" },
  { id: "angry", src: "/scenes/angry.jpg" },
  { id: "frost", src: "/scenes/frost.jpg" },
  { id: "rain", src: "/scenes/rain.jpg" },
  { id: "wood", src: "/scenes/wood.jpg" },
  { id: "coat", src: "/scenes/coat.jpg" },
] as const;

export type PlateId = (typeof PLATES)[number]["id"];

export type Shot = {
  id: string;
  plate: PlateId;
  t0: number;
  t1: number;
  s0: number;
  s1: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  rain: number;
  frost?: boolean;
  lyric?: string;
  hit?: boolean;
  clock?: boolean;
};

export const SHOTS: Shot[] = [
  {
    id: "open",
    plate: "wide",
    t0: 0,
    t1: 1.2,
    s0: 1.05,
    s1: 1.1,
    x0: 0,
    y0: 1,
    x1: 0,
    y1: 0,
    rain: 0.4,
  },
  {
    id: "so",
    plate: "wide",
    t0: 1.2,
    t1: 4.25,
    s0: 1.1,
    s1: 1.18,
    x0: 0,
    y0: 0,
    x1: -1.5,
    y1: 0.6,
    rain: 0.55,
    lyric: "so horrible, so horrible",
  },
  {
    id: "done",
    plate: "close",
    t0: 4.25,
    t1: 7.75,
    s0: 1.04,
    s1: 1.14,
    x0: 0,
    y0: 2,
    x1: 0,
    y1: -1,
    rain: 0.42,
    lyric: "i'm done with this life, it's horrible",
  },
  {
    id: "sad",
    plate: "wide",
    t0: 7.75,
    t1: 11.15,
    s0: 1.16,
    s1: 1.06,
    x0: 2,
    y0: 0,
    x1: -2,
    y1: 1,
    rain: 0.36,
    lyric: "i'm not even sad, it's horrible",
  },
  {
    id: "mad",
    plate: "angry",
    t0: 11.15,
    t1: 14.55,
    s0: 1.05,
    s1: 1.16,
    x0: -1,
    y0: 0,
    x1: 1.5,
    y1: -0.4,
    rain: 0.88,
    lyric: "i'm angry and mad, it's horrible",
  },
  {
    id: "rain",
    plate: "rain",
    t0: 14.55,
    t1: 18.05,
    s0: 1.08,
    s1: 1.22,
    x0: 0,
    y0: 1,
    x1: 0.4,
    y1: -2,
    rain: 1,
    lyric: "and we still have much raining, it's horrible",
  },
  {
    id: "freeze",
    plate: "frost",
    t0: 18.05,
    t1: 21.55,
    s0: 1.06,
    s1: 1.12,
    x0: 0,
    y0: 0,
    x1: 0,
    y1: 1.2,
    rain: 0.14,
    frost: true,
    lyric: "freeze up and complaining, it's horrible",
  },
  {
    id: "tear",
    plate: "wood",
    t0: 21.55,
    t1: 25.05,
    s0: 1.06,
    s1: 1.16,
    x0: -0.4,
    y0: 0,
    x1: 1,
    y1: -0.6,
    rain: 0.1,
    lyric: "no tear in my eyes, it's horrible",
  },
  {
    id: "hang",
    plate: "coat",
    t0: 25.05,
    t1: 28.45,
    s0: 1.05,
    s1: 1.12,
    x0: 0,
    y0: 0.4,
    x1: -0.8,
    y1: -0.3,
    rain: 0.06,
    lyric: "just dry and left hanging, it's horrible",
  },
  {
    id: "time",
    plate: "wide",
    t0: 28.45,
    t1: 31.7,
    s0: 1.14,
    s1: 1.05,
    x0: 0,
    y0: -1,
    x1: 0,
    y1: 2.2,
    rain: 0.5,
    clock: true,
    lyric: "whose time is it anyway?",
  },
  {
    id: "h1",
    plate: "angry",
    t0: 31.7,
    t1: 33.95,
    s0: 1.08,
    s1: 1.18,
    x0: 1,
    y0: 0,
    x1: -1,
    y1: 0,
    rain: 0.92,
    hit: true,
  },
  {
    id: "h2",
    plate: "close",
    t0: 33.95,
    t1: 35.25,
    s0: 1.06,
    s1: 1.18,
    x0: 0,
    y0: 1,
    x1: 0,
    y1: -1,
    rain: 0.7,
    hit: true,
  },
  {
    id: "h3",
    plate: "wide",
    t0: 35.25,
    t1: 37.45,
    s0: 1.1,
    s1: 1.2,
    x0: -1.4,
    y0: 0,
    x1: 1.4,
    y1: 0,
    rain: 0.86,
    hit: true,
  },
  {
    id: "out",
    plate: "wide",
    t0: 37.45,
    t1: 40.95,
    s0: 1.16,
    s1: 1.02,
    x0: 0,
    y0: 0,
    x1: 0,
    y1: 0.8,
    rain: 0.36,
    hit: true,
  },
];

/** Half-second RMS of the track, normalized. */
const ENERGY = [
  0, 0.227, 0.164, 0.325, 0.225, 0.164, 0.362, 0.17, 0.216, 0.157, 0.223, 0.25, 0.254, 0.37,
  0.332, 0.192, 0.174, 0.201, 0.236, 0.272, 0.349, 0.3, 0.144, 0.178, 0.169, 0.225, 0.219, 0.352,
  0.418, 0.377, 0.366, 0.295, 0.291, 0.222, 0.387, 0.328, 0.29, 0.362, 0.215, 0.266, 0.259, 0.446,
  0.397, 0.34, 0.386, 0.278, 0.372, 0.198, 0.384, 0.361, 0.227, 0.364, 0.24, 0.238, 0.232, 0.359,
  0.707, 0.421, 0.321, 0.342, 0.254, 0.233, 0.203, 0.712, 0.617, 0.606, 0.514, 0.413, 0.923, 0.349,
  0.831, 0.681, 0.6, 0.57, 0.529, 1, 0.367, 0.308, 0.09, 0.038, 0.021, 0,
];

export function shotAt(t: number) {
  for (let i = SHOTS.length - 1; i >= 0; i--) {
    if (t >= SHOTS[i].t0) return SHOTS[i];
  }
  return SHOTS[0];
}

export function energyAt(t: number) {
  const i = t / 0.5;
  const a = Math.max(0, Math.min(ENERGY.length - 1, Math.floor(i)));
  const b = Math.min(ENERGY.length - 1, a + 1);
  const u = Math.min(1, Math.max(0, i - Math.floor(i)));
  return ENERGY[a] * (1 - u) + ENERGY[b] * u;
}

export function smooth(u: number) {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
}

export type Mood = "street" | "angry" | "frost" | "rain" | "dry" | "close";

export function moodFor(plate: PlateId): Mood {
  if (plate === "angry") return "angry";
  if (plate === "frost") return "frost";
  if (plate === "rain") return "rain";
  if (plate === "wood" || plate === "coat") return "dry";
  if (plate === "close") return "close";
  return "street";
}

export function moodAt(shot: Shot): Mood {
  return moodFor(shot.plate);
}

export function rainFor(plate: PlateId): number {
  if (plate === "angry") return 0.92;
  if (plate === "rain") return 1;
  if (plate === "frost") return 0.12;
  if (plate === "wood" || plate === "coat") return 0.03;
  if (plate === "close") return 0.3;
  return 0.46;
}
