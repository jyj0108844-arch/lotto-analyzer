// 바즐모 2종소형 기능시험 연습장 v4 — 시간대/날씨 4종 프리셋
//   맑은 낮 · 황금 노을 · 비 오는 날 · 야간 시험장
// 하늘/안개/태양·달/환경맵/가로등/아스팔트 젖음/비/아파트 불빛/헤드라이트를 한 곳에서 정의한다.

export const WEATHERS = [
  { id: 'day', name: '맑은 낮', short: '낮', icon: '☀️' },
  { id: 'sunset', name: '황금 노을', short: '노을', icon: '🌇' },
  { id: 'rain', name: '비 오는 날', short: '비', icon: '🌧️' },
  { id: 'night', name: '야간 시험장', short: '야간', icon: '🌙' },
];

export const WEATHER_IDS = WEATHERS.map((w) => w.id);

// [r,g,b] 는 선형(linear) HDR 색 — 환경맵(PMREM)용, hex 는 화면색
export const WEATHER_PRESETS = {
  day: {
    id: 'day',
    sky: {
      top: 0x2a6fc9, mid: 0x88c2f0, bottom: 0xeaf4ff,
      sunColor: 0xfff1cf, cloudTh: 0.50, cloudMix: 0.86,
      cloudLight: [0.98, 0.99, 1.0], cloudShade: [0.78, 0.84, 0.94], stars: 0,
      sunSize: 1.0, horizonGlow: 0.22,
    },
    fog: { color: 0xcfe2f4, near: 135, far: 520 },
    hemi: { sky: 0xcfe6ff, ground: 0x8f927c, intensity: 0.55 },
    ambient: { color: 0xffffff, intensity: 0.06 },
    sun: { color: 0xfff0d8, intensity: 2.4, offset: [15, 30, 17] },
    exposure: 1.08,
    env: {
      top: [0.30, 0.58, 1.12], hor: [1.12, 1.10, 1.0], gnd: [0.27, 0.28, 0.30],
      sun: [13, 11.5, 8.5], sunDir: [15, 30, 17], fill: [3.2, 3.4, 3.8], fillPos: [-24, 18, -22],
      intensity: 0.85,
    },
    lamps: { emissive: 0.35, sprite: 0, lights: 0 },
    apartments: { emissive: 0.0 },
    wet: 0,
    rain: false,
    headlight: 0.0,
    grass: 0x9fb87a,
    asphalt: 0xffffff,
    contactOpacity: 0.62,
  },

  sunset: {
    id: 'sunset',
    sky: {
      top: 0x2b3e7a, mid: 0xd8663f, bottom: 0xffd28a,
      sunColor: 0xffb45e, cloudTh: 0.44, cloudMix: 0.86,
      cloudLight: [1.0, 0.72, 0.46], cloudShade: [0.44, 0.27, 0.36], stars: 0.10,
      sunSize: 1.35, horizonGlow: 0.34,
    },
    fog: { color: 0xeea25f, near: 95, far: 430 },
    hemi: { sky: 0xffb98a, ground: 0x5c4a5a, intensity: 0.55 },
    ambient: { color: 0xffd9b0, intensity: 0.08 },
    sun: { color: 0xff9d54, intensity: 2.7, offset: [42, 10.5, 24] },
    exposure: 1.06,
    env: {
      top: [0.22, 0.30, 0.62], hor: [1.35, 0.74, 0.40], gnd: [0.30, 0.22, 0.24],
      sun: [18, 9.5, 4.5], sunDir: [42, 10.5, 24], fill: [2.2, 1.9, 2.2], fillPos: [-24, 18, -22],
      intensity: 0.85,
    },
    lamps: { emissive: 1.7, sprite: 0.5, lights: 0.35 },
    apartments: { emissive: 0.5 },
    wet: 0,
    rain: false,
    headlight: 0.45,
    grass: 0xb59a72,
    asphalt: 0xffe9d2,
    contactOpacity: 0.58,
  },

  rain: {
    id: 'rain',
    sky: {
      top: 0x3b4756, mid: 0x6a7887, bottom: 0x9aa6b3,
      sunColor: 0xdfe6ee, cloudTh: 0.20, cloudMix: 0.95,
      cloudLight: [0.60, 0.64, 0.70], cloudShade: [0.28, 0.31, 0.36], stars: 0,
      sunSize: 0.0, horizonGlow: 0.08,
    },
    fog: { color: 0x98a4b0, near: 55, far: 270 },
    hemi: { sky: 0xbfcbd8, ground: 0x6f7478, intensity: 0.88 },
    ambient: { color: 0xdfe6ee, intensity: 0.12 },
    sun: { color: 0xdfe6ee, intensity: 0.85, offset: [10, 42, 12] },
    exposure: 0.99,
    env: {
      top: [0.34, 0.40, 0.46], hor: [0.72, 0.76, 0.80], gnd: [0.22, 0.23, 0.25],
      sun: [2.4, 2.5, 2.6], sunDir: [10, 42, 12], fill: [1.6, 1.7, 1.8], fillPos: [-24, 18, -22],
      intensity: 0.95,
    },
    lamps: { emissive: 1.5, sprite: 0.35, lights: 0.28 },
    apartments: { emissive: 0.4 },
    wet: 1,
    rain: true,
    headlight: 0.7,
    grass: 0x7c9570,
    asphalt: 0xbcc6d0,
    contactOpacity: 0.42,
  },

  night: {
    id: 'night',
    sky: {
      top: 0x050a18, mid: 0x0d1e3a, bottom: 0x1b3355,
      sunColor: 0xbfd4ff, cloudTh: 0.42, cloudMix: 0.55,
      cloudLight: [0.24, 0.30, 0.44], cloudShade: [0.05, 0.08, 0.14], stars: 0.95,
      sunSize: 0.7, horizonGlow: 0.10,
    },
    fog: { color: 0x0c172b, near: 65, far: 380 },
    hemi: { sky: 0x4a6a9c, ground: 0x22242e, intensity: 0.62 },
    ambient: { color: 0x40557a, intensity: 0.16 },
    sun: { color: 0xa8c0ff, intensity: 0.95, offset: [-18, 32, -14] },
    exposure: 1.06,
    env: {
      top: [0.04, 0.08, 0.18], hor: [0.16, 0.22, 0.34], gnd: [0.05, 0.06, 0.08],
      sun: [2.6, 3.0, 4.2], sunDir: [-18, 32, -14], fill: [0.5, 0.6, 0.9], fillPos: [-24, 18, -22],
      intensity: 0.55,
    },
    lamps: { emissive: 3.2, sprite: 1.0, lights: 1.0 },
    apartments: { emissive: 1.0 },
    wet: 0,
    rain: false,
    headlight: 1.0,
    grass: 0x5f7658,
    asphalt: 0xdfe7f5,
    contactOpacity: 0.5,
  },
};

export function getWeatherPreset(id) {
  return WEATHER_PRESETS[id] || WEATHER_PRESETS.day;
}
