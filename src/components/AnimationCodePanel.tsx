import React, { useState } from 'react';
import type { AnimationTrack } from '../types/studio';
import { trackToCss } from '../exporters/componentExporter';
import { parseAnimationCss } from '../exporters/parseAnimationCss';

export const AnimationCodePanel: React.FC<{
  tracks: AnimationTrack[];
  duration: number;
  loop: boolean;
  onApply: (next: { tracks: AnimationTrack[]; duration: number; loop: boolean }) => void;
}> = ({ tracks, duration, loop, onApply }) => {
  const [typed, setTyped] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const generated = tracks.map((t) => trackToCss(t, duration, loop, false)).filter(Boolean).join('\n\n');

  return (
    <section className="h-full w-full min-h-0 flex flex-col border-t border-l border-studio-border bg-[#0b0e14]">
      <h3 className="px-3 py-1 text-xs text-slate-300 border-b border-studio-border">
        Animación (CSS){' '}
        {invalid && <span role="status" className="text-amber-300">· incompleto, aún sin aplicar</span>}
      </h3>
      <textarea
        aria-label="Código CSS de las animaciones"
        spellCheck={false}
        disabled={!generated}
        placeholder="Anima un elemento y su código aparecerá aquí."
        value={typed ?? generated}
        onChange={(e) => {
          setTyped(e.target.value);
          const next = parseAnimationCss(e.target.value, tracks);
          setInvalid(!next);
          if (next) onApply(next);
        }}
        onBlur={() => { setTyped(null); setInvalid(false); }}
        className="flex-1 resize-none bg-transparent p-3 font-mono text-xs leading-5 text-slate-200 outline-none focus-visible:ring-1 ring-inset ring-indigo-500"
      />
    </section>
  );
};
