import { LANDMARKS, ROADS, WATER_LEVEL, WORLD_SEED } from './config.js';

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (min, max, value) => {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
};

export function hash2(x, z, seed = WORLD_SEED) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz) * 2 - 1;
}

export function fbm(x, z, octaves = 4) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let total = 0;
  for (let i = 0; i < octaves; i += 1) {
    value += noise2(x * frequency, z * frequency) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return value / total;
}

export function distanceToSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq === 0 ? 0 : clamp(((x - ax) * dx + (z - az) * dz) / lengthSq, 0, 1);
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

export function roadDistance(x, z) {
  let nearest = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i += 1) {
      const [ax, az] = road[i];
      const [bx, bz] = road[i + 1];
      nearest = Math.min(nearest, distanceToSegment(x, z, ax, az, bx, bz));
    }
  }
  return nearest;
}

export function heightAt(x, z) {
  const broad = fbm(x * 0.0055, z * 0.0055, 4);
  const detail = fbm(x * 0.022 + 90, z * 0.022 - 40, 3);
  const ridge = 1 - Math.abs(noise2(x * 0.009 - 200, z * 0.009 + 100));
  let height = 6 + broad * 24 + detail * 4 + ridge * 3;

  for (const landmark of LANDMARKS) {
    const distance = Math.hypot(x - landmark.x, z - landmark.z);
    if (distance < landmark.radius * 1.8) {
      const blend = 1 - smoothstep(landmark.radius * 0.65, landmark.radius * 1.8, distance);
      height = lerp(height, landmark.height, blend);
    }
  }
  return height;
}

export function biomeAt(x, z) {
  const height = heightAt(x, z);
  const moisture = fbm(x * 0.008 + 500, z * 0.008 - 300, 3);
  if (height < WATER_LEVEL + 0.9) return 'shore';
  if (height > 27) return 'highlands';
  if (moisture > 0.08) return 'forest';
  return 'meadow';
}

export function isNearLandmark(x, z, padding = 0) {
  return LANDMARKS.some((landmark) => Math.hypot(x - landmark.x, z - landmark.z) < landmark.radius * 0.65 + padding);
}

export function formatTime(timeOfDay) {
  const hours = Math.floor(timeOfDay * 24);
  const minutes = Math.floor((timeOfDay * 24 - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
