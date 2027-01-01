import React, { useState } from 'react';
import { Diamond, Trash2 } from 'lucide-react';
import type { RigBoneInfo, RigKeyframeValues, RigTrack } from '../types/studio';
import { DEFAULT_RIG_VALUES, evaluateRigTrackAtTime } from '../engine/rig';
import { NumberField } from './NumberField';

export interface Motion3DProps {
  rigTracks: RigTrack[];
  bones: RigBoneInfo[];
  onUpsert: (target: string, isBone: boolean, values: RigKeyframeValues, time: number) => void;
  onDelete: (target: string, keyframeId: string) => void;
  onSeek: (time: number) => void;
}

const FIELDS: [string, keyof RigKeyframeValues, number, number, number][] = [
  ['Rotación X (°)', 'rotX', -360, 360, 1],
  ['Rotación Y (°)', 'rotY', -360, 360, 1],
  ['Rotación Z (°)', 'rotZ', -360, 360, 1],
  ['Posición X', 'posX', -3, 3, 0.05],
  ['Posición Y', 'posY', -3, 3, 0.05],
  ['Posición Z', 'posZ', -3, 3, 0.05],
  ['Escala', 'scale', 0.1, 3, 0.05],
];

/** Pestaña «Animación» de una capa con modelo 3D. */
export const Model3DMotion: React.FC<Motion3DProps & { currentTime: number }> = ({ rigTracks, bones, currentTime, onUpsert, onDelete, onSeek }) => {
  const [target, setTarget] = useState('__root__');
  const track = rigTracks.find((t) => t.targetName === target);
  const values = track ? evaluateRigTrackAtTime(track, currentTime) : { ...DEFAULT_RIG_VALUES };
  const set = (key: keyof RigKeyframeValues, n: number) =>
    onUpsert(target, target !== '__root__', { ...values, [key]: n }, currentTime);

  return (
    <div className="space-y-3">
      <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-200">
        Animación 3D en <span className="font-mono font-bold">{currentTime.toFixed(2)}s</span>. Para girarlo al hacer scroll usa ⋯ → Efecto scroll.
      </div>
      {bones.length > 0 && (
        <label className="block space-y-1 text-[11px] text-slate-400">
          Parte a animar
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1 text-white">
            <option value="__root__">Objeto completo</option>
            {bones.map((b) => <option key={b.name} value={b.name}>Hueso: {b.name}</option>)}
          </select>
        </label>
      )}
      {FIELDS.map(([label, key, min, max, step]) => (
        <div key={key} className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">{label}</span>
            <NumberField label={label} value={values[key]} step={step} onChange={(n) => n !== null && set(key, n)} className="w-20 text-right" />
          </div>
          <input type="range" aria-label={`${label} (deslizador)`} min={min} max={max} step={step} value={values[key]}
            onChange={(e) => set(key, Number(e.target.value))} className="w-full accent-cyan-400" />
        </div>
      ))}
      <button onClick={() => onUpsert(target, target !== '__root__', values, currentTime)}
        className="w-full py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold flex items-center justify-center gap-1.5">
        <Diamond className="w-3.5 h-3.5" /> Fijar keyframe 3D en {currentTime.toFixed(2)}s
      </button>
      {track && (
        <ul aria-label="Keyframes 3D" className="space-y-1">
          {track.keyframes.map((k) => (
            <li key={k.id} className="flex items-center justify-between rounded border border-studio-border bg-studio-bg px-2 py-1">
              <button onClick={() => onSeek(k.time)} className="font-mono text-slate-200">{k.time.toFixed(2)}s</button>
              <button onClick={() => onDelete(target, k.id)} aria-label={`Borrar keyframe en ${k.time} segundos`} title="Borrar keyframe" className="p-1 text-slate-500 hover:text-rose-400">
                <Trash2 className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
