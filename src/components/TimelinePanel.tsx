import React, { useRef, useState } from 'react';
import { Play, Pause, Square, Repeat, Plus, Trash2 } from 'lucide-react';
import type { AnimationTrack, CanvasNode } from '../types/studio';
import type { ScrollEffect } from '../engine/scrollApply';
import { findNodeById } from '../engine/domParser';

interface TimelinePanelProps {
  mode3d?: boolean;
  nodes: CanvasNode[];
  effects: ScrollEffect[];
  onTrackSpeed: (nodeId: string, factor: number) => void;
  onEffectSpeed: (nodeId: string, speed: number) => void;
  onRemoveEffect: (nodeId: string) => void;
  tracks: AnimationTrack[];
  selectedNode: CanvasNode | null;
  selectedKeyframeId: string | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  loop: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onSeek: (time: number) => void;
  onChangeDuration: (dur: number) => void;
  onAddTrackForSelected: () => void;
  onAddKeyframe: (time: number, nodeId?: string) => void;
  onExtend: (time: number, nodeId?: string) => void;
  onRemoveTrack: (nodeId: string) => void;
  onSelectKeyframe: (nodeId: string, kfId: string, time: number) => void;
  onMoveKeyframe: (nodeId: string, kfId: string, newTime: number) => void;
  onDeleteKeyframe: (nodeId: string, kfId: string) => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  tracks,
  nodes,
  effects,
  onTrackSpeed,
  onEffectSpeed,
  onRemoveEffect,
  selectedNode,
  selectedKeyframeId,
  currentTime,
  duration,
  isPlaying,
  loop,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onSeek,
  onChangeDuration,
  onAddTrackForSelected,
  onAddKeyframe,
  onExtend,
  onRemoveTrack,
  onSelectKeyframe,
  onMoveKeyframe,
  onDeleteKeyframe,
  mode3d,
}) => {
  const rulerRef = useRef<HTMLDivElement>(null);

  const clientXToTime = (clientX: number): number => {
    if (!rulerRef.current) return 0;
    const rect = rulerRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Number((ratio * duration).toFixed(2));
  };

  const [menu, setMenu] = useState<{ x: number; y: number; t: number; id?: string; kf?: string } | null>(null);

  const extendAt = (x: number, id?: string) => {
    const r = rulerRef.current!.getBoundingClientRect();
    let t = clientXToTime(x);
    if ((x - r.left) / r.width > 0.95) onChangeDuration((t = Number((duration + 0.5).toFixed(2))));
    onExtend(t, id);
  };

  const pointer = (id?: string) => ({
    onDoubleClick: (e: React.MouseEvent) => onAddKeyframe(clientXToTime(e.clientX), id),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, t: clientXToTime(e.clientX), id });
    },
    onAuxClick: (e: React.MouseEvent) => e.button === 1 && extendAt(e.clientX, id),
  });

  const handleRulerMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return e.preventDefault();
    onSeek(clientXToTime(e.clientX));
    const onMove = (ev: MouseEvent) => onSeek(clientXToTime(ev.clientX));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleKeyframeDrag = (e: React.MouseEvent, nodeId: string, kfId: string) => {
    e.stopPropagation();
    const onMove = (ev: MouseEvent) => {
      onMoveKeyframe(nodeId, kfId, clientXToTime(ev.clientX));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // La selección manda: se ve su animación y la de sus hijos; sin selección, todas.
  const current = selectedNode ? findNodeById(nodes, selectedNode.id) : null;
  const walk = (list: CanvasNode[], depth: number): { node: CanvasNode; depth: number }[] =>
    list.flatMap((node) => [{ node, depth }, ...walk(node.children, depth + 1)]);
  const scope = walk(current ? [current] : nodes, 0);
  const rows = scope.flatMap(({ node, depth }) => {
    const track = tracks.find((t) => t.nodeId === node.id);
    const effect = effects.find((e) => e.nodeId === node.id);
    return [
      ...(track ? [{ key: node.id, depth, track, effect: undefined }] : []),
      ...(effect ? [{ key: `scroll:${node.id}`, depth, track: undefined, effect }] : []),
    ];
  });
  for (const track of tracks) {
    if (track.nodeId.startsWith('rig:')) rows.push({ key: track.nodeId, depth: 0, track, effect: undefined });
  }
  const picked = rows.find((r) => r.track?.keyframes.some((k) => k.id === selectedKeyframeId))?.track;
  const speeds = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  const select = 'w-14 bg-studio-bg border border-studio-border rounded text-[10px] text-slate-300';

  const playheadPct = Math.min(100, Math.max(0, (currentTime / duration) * 100));
  const ticks = Array.from({ length: Math.ceil(duration * 2) + 1 }, (_, i) => i * 0.5).filter(
    (t) => t <= duration
  );

  return (
    <section className="h-full w-full bg-studio-panel border-t border-studio-border flex flex-col select-none">
      <div className="h-10 px-3 border-b border-studio-border flex items-center justify-between bg-studio-elevated/40">
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className="w-7 h-7 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center transition"
            title={isPlaying ? 'Pausar' : 'Reproducir'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            onClick={onStop}
            className="w-7 h-7 rounded-md bg-studio-bg hover:bg-slate-700 text-slate-300 border border-studio-border flex items-center justify-center transition"
            title="Detener y volver a 0s"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={onToggleLoop}
            className={`px-2 py-1 rounded-md text-[11px] border flex items-center gap-1 transition ${
              loop
                ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                : 'bg-studio-bg border-studio-border text-slate-400'
            }`}
            title="Activar/desactivar bucle"
          >
            <Repeat className="w-3 h-3" />
            <span>Loop</span>
          </button>

          <div className="ml-2 font-mono text-xs text-slate-200 bg-studio-bg px-2.5 py-1 rounded border border-studio-border">
            {currentTime.toFixed(2)}s <span className="text-slate-500">/ {duration.toFixed(1)}s</span>
          </div>

          <label className="text-[11px] text-slate-400 ml-2 flex items-center gap-1.5">
            <span>Duración:</span>
            <input
              type="number"
              min={0.5}
              max={20}
              step={0.5}
              value={duration}
              onChange={(e) => onChangeDuration(Math.max(0.5, parseFloat(e.target.value) || 2))}
              className="w-14 bg-studio-bg border border-studio-border rounded px-1.5 py-0.5 text-xs font-mono text-white"
            />
            <span>s</span>
          </label>
        </div>

        {mode3d && <span className="ml-3 text-[11px] font-semibold text-cyan-300">Animación 3D</span>}
        <button
          onClick={() => picked && selectedKeyframeId && onDeleteKeyframe(picked.nodeId, selectedKeyframeId)}
          disabled={!picked}
          className="ml-auto mr-2 px-2.5 py-1 rounded-md text-xs border border-rose-500/40 text-rose-200 disabled:opacity-40 flex items-center gap-1.5"
        >
          <Trash2 className="w-3 h-3" /> Borrar keyframe
        </button>
        <button
          onClick={() => onAddKeyframe(currentTime)}
          disabled={!selectedNode && !mode3d}
          className="mr-2 px-2.5 py-1 rounded-md text-xs border border-studio-border text-slate-200 disabled:opacity-40"
        >
          + Keyframe
        </button>
        {!mode3d && <button
          onClick={onAddTrackForSelected}
          disabled={!selectedNode}
          className="px-2.5 py-1 rounded-md text-xs bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 text-amber-200 border border-amber-500/40 flex items-center gap-1.5 transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{selectedNode ? `Animar <${selectedNode.tag}>` : 'Selecciona un elemento'}</span>
        </button>}
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex border-b border-studio-border h-7 shrink-0 bg-studio-bg">
          <div className="w-56 px-3 flex items-center text-[10px] uppercase tracking-wider text-slate-500 border-r border-studio-border shrink-0">
            {mode3d ? 'Objeto y huesos 3D' : current ? `<${current.tag}> y sus hijos` : 'Capas animadas'} ({rows.length})
          </div>
          <div
            ref={rulerRef}
            onMouseDown={handleRulerMouseDown}
            {...pointer()}
            onWheel={(e) => extendAt(e.clientX)}
            role="slider"
            tabIndex={0}
            aria-label="Cabezal de tiempo. Flechas para mover, Enter agrega keyframe"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={currentTime}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0;
              if (step) onSeek(Number(Math.max(0, Math.min(duration, currentTime + step)).toFixed(2)));
              else if (e.key === 'Enter') onAddKeyframe(currentTime);
              else return;
              e.preventDefault();
            }}
            className="flex-1 relative cursor-ew-resize overflow-hidden focus-visible:ring-2 ring-inset ring-amber-400"
          >
            {ticks.map((t) => {
              const left = `${(t / duration) * 100}%`;
              return (
                <div
                  key={t}
                  style={{ left }}
                  className="absolute top-0 bottom-0 border-l border-slate-700/70 pl-1 text-[9px] font-mono text-slate-500 pointer-events-none"
                >
                  {t}s
                </div>
              );
            })}
            <div
              style={{ left: `${playheadPct}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-rose-500 pointer-events-none z-20"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-rose-500 rotate-45 -mt-0.5" />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto relative">
          {rows.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              {mode3d ? 'Sin animación 3D. Usa «+ Keyframe» o el panel de la derecha.' : current ? `<${current.tag}> y sus hijos no tienen animación. Haz clic en "Animar".` : 'No hay pistas de animación. Selecciona un elemento y haz clic en "Animar".'}
            </div>
          ) : (
            rows.map(({ key, depth, track, effect }) => !track ? (
              <div key={key} className="flex h-10 border-b border-studio-border/60">
                <div className="w-56 pr-3 flex items-center justify-between gap-1 border-r border-studio-border shrink-0 text-xs" style={{ paddingLeft: 12 + depth * 12 }}>
                  <span className="truncate text-emerald-300">Scroll &lt;{findNodeById(nodes, effect!.nodeId)?.tag}&gt;</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <select aria-label="Velocidad del scroll" className={select} value={effect!.speed} onChange={(e) => onEffectSpeed(effect!.nodeId, Number(e.target.value))}>
                      {speeds.map((v) => <option key={v} value={v}>{v}×</option>)}
                    </select>
                    <button onClick={() => onRemoveEffect(effect!.nodeId)} className="p-1 text-slate-500 hover:text-rose-400" title="Quitar efecto scroll">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                </div>
                <div className="flex-1 flex items-center px-3 text-[10px] text-slate-500">
                  Avanza con el scroll de la página · {effect!.area === 'parent' ? 'dentro de su padre' : 'por toda la ventana'}
                </div>
              </div>
            ) : (
              <div
                key={key}
                className="flex h-10 border-b border-studio-border/60 hover:bg-studio-elevated/30"
              >
                <div className="w-56 pr-3 flex items-center justify-between gap-1 border-r border-studio-border shrink-0 text-xs" style={{ paddingLeft: 12 + depth * 12 }}>
                  <div className="truncate text-slate-200" title={track.label}>
                    {track.label}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {track.delay > 0 && (
                      <span className="text-[9px] font-mono text-slate-400">+{track.delay}s</span>
                    )}
                    {!track.nodeId.startsWith('rig:') && (
                      <select aria-label={`Velocidad de ${track.label}`} title="Cambiar velocidad" className={select} value=""
                        onChange={(e) => onTrackSpeed(track.nodeId, Number(e.target.value))}>
                        <option value="" hidden>{Math.max(0, ...track.keyframes.map((k) => k.time)).toFixed(1)}s</option>
                        {speeds.filter((v) => v !== 1).map((v) => <option key={v} value={v}>{v}× velocidad</option>)}
                      </select>
                    )}
                    <button
                      onClick={() => onRemoveTrack(track.nodeId)}
                      className="p-1 text-slate-500 hover:text-rose-400"
                      title="Eliminar pista"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div
                  {...pointer(track.nodeId)}
                  onMouseDown={(e) => (e.button === 0 ? onSeek(clientXToTime(e.clientX)) : e.preventDefault())}
                  className="flex-1 relative bg-[#0b0e14]/70 cursor-pointer"
                >
                  <div
                    style={{ left: `${playheadPct}%` }}
                    className="absolute top-0 bottom-0 w-px bg-rose-500/70 pointer-events-none z-10"
                  />

                  {track.keyframes.length >= 2 &&
                    (() => {
                      const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
                      const startPct = (sorted[0].time / duration) * 100;
                      const endPct = (sorted[sorted.length - 1].time / duration) * 100;
                      return (
                        <div
                          style={{ left: `${startPct}%`, width: `${Math.max(0.5, endPct - startPct)}%` }}
                          className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-indigo-500/35 border border-indigo-400/40 pointer-events-none"
                        />
                      );
                    })()}

                  {track.keyframes.map((kf) => {
                    const leftPct = Math.min(100, Math.max(0, (kf.time / duration) * 100));
                    const isSelectedKf = kf.id === selectedKeyframeId;
                    return (
                      <button
                        key={kf.id}
                        style={{ left: `${leftPct}%` }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onSelectKeyframe(track.nodeId, kf.id, kf.time);
                          setMenu({ x: e.clientX, y: e.clientY, t: kf.time, id: track.nodeId, kf: kf.id });
                        }}
                        onMouseDown={(e) => {
                          if (e.button !== 0) return e.stopPropagation();
                          // Safari no enfoca botones al hacer clic: sin foco, Supr borraría el elemento.
                          e.currentTarget.focus();
                          onSelectKeyframe(track.nodeId, kf.id, kf.time);
                          handleKeyframeDrag(e, track.nodeId, kf.id);
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onDeleteKeyframe(track.nodeId, kf.id);
                        }}
                        aria-label={`Keyframe de ${track.label} en ${kf.time} segundos`}
                        onFocus={() => onSelectKeyframe(track.nodeId, kf.id, kf.time)}
                        onKeyDown={(e) => {
                          const step = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0;
                          if (step) onMoveKeyframe(track.nodeId, kf.id, Number(Math.max(0, Math.min(duration, kf.time + step)).toFixed(2)));
                          else if (e.key === 'Delete' || e.key === 'Backspace') onDeleteKeyframe(track.nodeId, kf.id);
                          else return;
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        title={`t=${kf.time}s (${kf.easing}) — Arrastra para mover, doble clic para borrar`}
                        className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 border z-20 transition-transform hover:scale-125 ${
                          isSelectedKf
                            ? 'bg-amber-400 border-white scale-110 shadow-md shadow-amber-400/40'
                            : 'bg-indigo-400 border-slate-900'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      {menu && (
        <div className="fixed inset-0 z-50" onClick={() => setMenu(null)} onKeyDown={(e) => e.key === 'Escape' && setMenu(null)}>
          <div role="menu" style={{ left: menu.x, bottom: window.innerHeight - menu.y }} className="absolute flex flex-col p-1 rounded-md bg-studio-elevated border border-studio-border text-xs text-slate-200">
            {menu.kf && (
              <button role="menuitem" className="px-3 py-1.5 text-left text-rose-300 hover:bg-rose-600 hover:text-white" onClick={() => onDeleteKeyframe(menu.id!, menu.kf!)}>Borrar keyframe en {menu.t}s</button>
            )}
            <button autoFocus role="menuitem" className="px-3 py-1.5 text-left hover:bg-indigo-600" onClick={() => onAddKeyframe(menu.t, menu.id)}>Agregar keyframe en {menu.t}s</button>
            <button role="menuitem" className="px-3 py-1.5 text-left hover:bg-indigo-600" onClick={() => onExtend(menu.t, menu.id)}>Extender animación hasta {menu.t}s</button>
          </div>
        </div>
      )}
    </section>
  );
};
