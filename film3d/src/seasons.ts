// Seasonal engine: tapping the bench/chair cycles smoothly across
// Autumn -> Winter -> Spring -> Summer, shifting foliage, snow/frost, precipitation, and atmosphere.
import * as THREE from "three";

export type Season = "autumn" | "winter" | "spring" | "summer";

export type SeasonState = {
  season: Season;
  frost: number;         // 0..1 ice & snow glaze
  foliageScale: number;  // 0..1.15 leaf cluster density/scale
  foliageCol: THREE.Color;
  leafFall: number;      // 0..1 tumbling autumn leaves / spring petals
  rainBias: number;      // baseline rain multiplier
  windBias: number;      // seasonal wind offset
  wetness: number;       // surface wetness
};

export const SEASON_ORDER: Season[] = ["autumn", "winter", "spring", "summer"];

type Preset = {
  frost: number;
  foliageScale: number;
  foliageHex: number;
  leafFall: number;
  rainBias: number;
  windBias: number;
  wetness: number;
};

const PRESETS: Record<Season, Preset> = {
  autumn: {
    frost: 0.0,
    foliageScale: 0.85,
    foliageHex: 0xa85624,
    leafFall: 1.0,
    rainBias: 0.72,
    windBias: -0.45,
    wetness: 0.88,
  },
  winter: {
    frost: 1.0,
    foliageScale: 0.0,
    foliageHex: 0xc2d8ee,
    leafFall: 0.0,
    rainBias: 0.55,
    windBias: 0.28,
    wetness: 0.45,
  },
  spring: {
    frost: 0.0,
    foliageScale: 0.78,
    foliageHex: 0x3b6a3c,
    leafFall: 0.25,
    rainBias: 0.85,
    windBias: -0.25,
    wetness: 0.95,
  },
  summer: {
    frost: 0.0,
    foliageScale: 1.12,
    foliageHex: 0x26482b,
    leafFall: 0.0,
    rainBias: 1.05,
    windBias: -0.75,
    wetness: 1.0,
  },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class SeasonSystem {
  target: Season = "autumn";
  state: SeasonState = {
    season: "autumn",
    frost: PRESETS.autumn.frost,
    foliageScale: PRESETS.autumn.foliageScale,
    foliageCol: new THREE.Color(PRESETS.autumn.foliageHex),
    leafFall: PRESETS.autumn.leafFall,
    rainBias: PRESETS.autumn.rainBias,
    windBias: PRESETS.autumn.windBias,
    wetness: PRESETS.autumn.wetness,
  };
  private tgtCol = new THREE.Color(PRESETS.autumn.foliageHex);

  cycle(): Season {
    const next = SEASON_ORDER[(SEASON_ORDER.indexOf(this.target) + 1) % SEASON_ORDER.length];
    this.setSeason(next);
    return next;
  }

  setSeason(s: Season) {
    this.target = s;
    this.state.season = s;
    this.tgtCol.setHex(PRESETS[s].foliageHex);
  }

  update(dt: number): SeasonState {
    const p = PRESETS[this.target];
    const k = 1 - Math.exp(-dt * 1.35);
    const st = this.state;
    st.frost = mix(st.frost, p.frost, k);
    st.foliageScale = mix(st.foliageScale, p.foliageScale, k);
    st.leafFall = mix(st.leafFall, p.leafFall, k);
    st.rainBias = mix(st.rainBias, p.rainBias, k);
    st.windBias = mix(st.windBias, p.windBias, k);
    st.wetness = mix(st.wetness, p.wetness, k);
    st.foliageCol.lerp(this.tgtCol, k);
    return st;
  }
}
