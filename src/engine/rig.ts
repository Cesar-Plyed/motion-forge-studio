import type { RigKeyframeValues, RigTrack } from '../types/studio';

export const DEFAULT_RIG_VALUES: RigKeyframeValues = { posX: 0, posY: 0, posZ: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 };

export function evaluateRigTrackAtTime(track: RigTrack, time: number): RigKeyframeValues {
  const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
  if (!sorted.length) return { ...DEFAULT_RIG_VALUES };
  if (time <= sorted[0].time) return { ...sorted[0].values };
  const i = sorted.findIndex((k) => k.time >= time);
  if (i < 0) return { ...sorted[sorted.length - 1].values };
  const a = sorted[i - 1];
  const b = sorted[i];
  const t = (time - a.time) / Math.max(0.0001, b.time - a.time);
  const p = t * t * (3 - 2 * t);
  const out = { ...DEFAULT_RIG_VALUES };
  for (const key of Object.keys(out) as (keyof RigKeyframeValues)[]) {
    out[key] = Number((a.values[key] + (b.values[key] - a.values[key]) * p).toFixed(3));
  }
  return out;
}
