import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

interface Props {
  id: string;
  title: string;
  /** Lado donde está el panel; el tirador queda hacia el centro. */
  side: 'left' | 'right' | 'bottom';
  size: number;
  min?: number;
  max?: number;
  children: React.ReactNode;
}

const load = (id: string, size: number) => {
  try { return { size, hidden: false, ...JSON.parse(localStorage.getItem(`mf-panel-${id}`) || '{}') }; }
  catch { return { size, hidden: false }; }
};

/** Panel que se puede ocultar y redimensionar; recuerda su estado. */
export const Panel: React.FC<Props> = ({ id, title, side, size, min = 160, max = 900, children }) => {
  const [state, setState] = useState<{ size: number; hidden: boolean }>(() => load(id, size));
  const drag = useRef<{ pos: number; size: number } | null>(null);
  useEffect(() => {
    try { localStorage.setItem(`mf-panel-${id}`, JSON.stringify(state)); } catch { /* sin almacenamiento */ }
  }, [id, state]);

  const vertical = side === 'bottom';
  const sign = side === 'left' ? 1 : -1;
  const resize = (next: number) => {
    const limit = (vertical ? window.innerHeight : window.innerWidth) * 0.7;
    setState((s) => ({ ...s, size: Math.round(Math.max(min, Math.min(max, limit, next))) }));
  };
  const Icon = side === 'left' ? ChevronLeft : side === 'right' ? ChevronRight : ChevronDown;
  const Open = side === 'left' ? ChevronRight : side === 'right' ? ChevronLeft : ChevronUp;

  if (state.hidden) {
    return (
      <button
        onClick={() => setState((s) => ({ ...s, hidden: false }))}
        title={`Mostrar ${title}`}
        aria-label={`Mostrar ${title}`}
        className={`shrink-0 flex items-center justify-center gap-1 bg-studio-panel border-studio-border text-[10px] text-slate-400 hover:text-white hover:bg-studio-elevated ${
          vertical ? 'h-5 w-full border-t' : `w-5 self-stretch flex-col ${side === 'left' ? 'border-r' : 'border-l'}`
        }`}
      >
        <Open className="w-3 h-3" />
        <span style={vertical ? undefined : { writingMode: 'vertical-rl' }}>{title}</span>
      </button>
    );
  }

  const handle = (
    <div
      role="separator"
      tabIndex={0}
      aria-label={`Cambiar tamaño de ${title}`}
      aria-orientation={vertical ? 'horizontal' : 'vertical'}
      className={`relative shrink-0 bg-studio-border hover:bg-indigo-500 focus-visible:bg-indigo-500 touch-none ${
        vertical ? 'h-1.5 w-full cursor-row-resize' : 'w-1.5 self-stretch cursor-col-resize'
      }`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { pos: vertical ? e.clientY : e.clientX, size: state.size };
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (drag.current) resize(drag.current.size + ((vertical ? e.clientY : e.clientX) - drag.current.pos) * sign);
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={(e) => {
        const grow: Record<string, number> = vertical ? { ArrowUp: 1, ArrowDown: -1 } : { ArrowRight: sign, ArrowLeft: -sign };
        const dir = grow[e.key];
        if (dir) { e.preventDefault(); resize(state.size + dir * 16); }
      }}
    >
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setState((s) => ({ ...s, hidden: true }))}
        title={`Ocultar ${title}`}
        aria-label={`Ocultar ${title}`}
        className={`absolute z-20 flex items-center justify-center rounded bg-studio-elevated border border-studio-border text-slate-300 hover:bg-indigo-600 hover:text-white ${
          vertical ? 'left-1/2 -translate-x-1/2 -top-1 h-3.5 w-10' : 'top-1/2 -translate-y-1/2 -left-1 w-3.5 h-10'
        }`}
      >
        <Icon className="w-3 h-3" />
      </button>
    </div>
  );

  return (
    <div
      className={`flex shrink-0 min-h-0 min-w-0 ${vertical ? 'flex-col w-full' : 'flex-row'}`}
      style={vertical ? { height: state.size } : { width: state.size }}
    >
      {side !== 'left' && handle}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">{children}</div>
      {side === 'left' && handle}
    </div>
  );
};
