import React, { useState } from 'react';
import colors from 'tailwindcss/colors';
import { mergeClasses } from '../engine/classConflicts';

const HUES = ['slate', 'red', 'orange', 'amber', 'lime', 'emerald', 'teal', 'cyan', 'blue', 'indigo', 'violet', 'pink'] as const;
const SHADES = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

/** Selector de un solo color para fondo o texto (clases de Tailwind). */
export const ColorPalette: React.FC<{ classes: string; onPick: (cls: string) => void }> = ({ classes, onPick }) => {
  const [target, setTarget] = useState<'bg' | 'text'>('bg');
  const [shade, setShade] = useState<(typeof SHADES)[number]>(500);
  const tokens = classes.split(/\s+/);
  // La clase vigente es la que desaparecería al poner otro color.
  const probe = `${target}-slate-50`;
  const current = tokens.find((t) => t && t !== probe && !mergeClasses(t, probe).split(' ').includes(t));

  return (
    <div className="space-y-2 p-2.5 rounded-lg bg-studio-bg border border-studio-border">
      <div className="flex items-center gap-1">
        {(['bg', 'text'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={target === t}
            onClick={() => setTarget(t)}
            className={`px-2 py-0.5 rounded text-[10px] ${target === t ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}
          >
            {t === 'bg' ? 'Fondo' : 'Texto'}
          </button>
        ))}
        <span className="ml-auto font-mono text-[10px] text-indigo-300">{current ?? 'sin color'}</span>
      </div>
      <select
        aria-label="Tono"
        value={shade}
        onChange={(e) => setShade(Number(e.target.value) as typeof shade)}
        className="w-full bg-studio-panel border border-studio-border rounded px-1.5 py-1 text-[11px] text-slate-200"
      >
        {SHADES.map((s) => <option key={s} value={s}>Intensidad {s}</option>)}
      </select>
      <div className="grid grid-cols-6 gap-1">
        {HUES.map((hue) => {
          const cls = `${target}-${hue}-${shade}`;
          return (
            <button
              key={hue}
              title={cls}
              aria-label={cls}
              aria-pressed={current === cls}
              onClick={() => onPick(cls)}
              style={{ background: colors[hue][shade] }}
              className={`h-6 rounded border ${current === cls ? 'border-white ring-2 ring-indigo-400' : 'border-black/30'}`}
            />
          );
        })}
      </div>
    </div>
  );
};
