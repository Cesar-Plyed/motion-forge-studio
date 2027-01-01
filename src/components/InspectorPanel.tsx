import React, { useState } from 'react';
import { Sliders, Sparkles, Diamond, RotateCcw } from 'lucide-react';
import type {
  AnimationTrack,
  CanvasNode,
  EasingName,
  KeyframeValues,
  UiLibraryId,
} from '../types/studio';
import { UI_LIBRARIES } from '../adapters/uiLibraries';
import { NumberField } from './NumberField';
import { ColorPalette } from './ColorPalette';
import { dedupeClasses, toggleClasses } from '../engine/classConflicts';
import { toHex } from '../engine/color';
import { ICON_ANIMATIONS } from '../engine/icons';
import {
  DEFAULT_KEYFRAME_VALUES,
  EASING_PRESETS,
  evaluateTrackAtTime,
} from '../engine/animator';
import {
  formatLayoutTransform,
  parseLayoutTransform,
  parsePx,
} from '../engine/transformUtils';

import { Model3DMotion, type Motion3DProps } from './Model3DMotion';

interface InspectorPanelProps {
  motion3d: Motion3DProps;
  /** Contenedor a animar cuando la selección forma pareja con un modelo 3D. */
  motionNode: CanvasNode | null;
  node: CanvasNode | null;
  uiLib: UiLibraryId;
  track: AnimationTrack | null;
  currentTime: number;
  selectedKeyframeId: string | null;
  onUpdateNode: (nodeId: string, updater: (n: CanvasNode) => CanvasNode) => void;
  onUpsertKeyframe: (node: CanvasNode, values: KeyframeValues, easing: EasingName) => void;
  onUpdateTrackDelay: (nodeId: string, delay: number) => void;
  onTrackColor: (node: CanvasNode, key: 'color' | 'background', value: string | null) => void;
  onApplyPreset: (node: CanvasNode, presetId: string) => void;
}

type NumericKey = 'x' | 'y' | 'scale' | 'rotate' | 'opacity';

const EASING_OPTIONS: { id: EasingName; label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'ease', label: 'Ease' },
  { id: 'ease-in', label: 'Ease In' },
  { id: 'ease-out', label: 'Ease Out' },
  { id: 'ease-in-out', label: 'Ease In Out' },
  { id: 'spring-pop', label: 'Spring Pop (Overshoot)' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  node,
  uiLib,
  track,
  currentTime,
  selectedKeyframeId,
  onUpdateNode,
  onUpsertKeyframe,
  onUpdateTrackDelay,
  onTrackColor,
  onApplyPreset,
  motion3d,
  motionNode,
}) => {
  const [tab, setTab] = useState<'styles' | 'motion'>('styles');
  const libSpec = UI_LIBRARIES[uiLib];

  if (!node) {
    return (
      <aside className="w-full h-full bg-studio-panel border-l border-studio-border p-4 text-xs text-slate-500 flex items-center justify-center text-center shrink-0">
        Selecciona un elemento en el lienzo o en el árbol de capas para inspeccionar sus estilos y animación.
      </aside>
    );
  }

  const toggleClass = (cls: string) =>
    onUpdateNode(node.id, (n) => ({ ...n, classes: toggleClasses(n.classes, cls) }));

  const layoutT = parseLayoutTransform(node.inlineStyle.transform);
  const widthVal = parsePx(node.inlineStyle.width);
  const heightVal = parsePx(node.inlineStyle.height);

  const updateLayoutField = (patch: Partial<{ x: number; y: number; rotate: number; width: string; height: string }>) => {
    onUpdateNode(node.id, (n) => {
      const nextStyle = { ...n.inlineStyle };
      const curT = parseLayoutTransform(nextStyle.transform);
      const nextT = {
        x: patch.x !== undefined ? patch.x : curT.x,
        y: patch.y !== undefined ? patch.y : curT.y,
        rotate: patch.rotate !== undefined ? patch.rotate : curT.rotate,
      };
      const formatted = formatLayoutTransform(nextT);
      if (formatted) nextStyle.transform = formatted;
      else delete nextStyle.transform;

      if (patch.width !== undefined) {
        if (patch.width) {
          nextStyle.width = patch.width;
          nextStyle['max-width'] = 'none';
        } else {
          delete nextStyle.width;
          delete nextStyle['max-width'];
        }
      }
      if (patch.height !== undefined) {
        if (patch.height) nextStyle.height = patch.height;
        else delete nextStyle.height;
      }

      return { ...n, inlineStyle: nextStyle };
    });
  };

  const target = motionNode ?? node;

  const activeKf = track?.keyframes.find(
    (k) => k.id === selectedKeyframeId && Math.abs(k.time + (track.delay || 0) - currentTime) < 0.06
  );
  const currentValues: KeyframeValues = activeKf
    ? activeKf.values
    : track
    ? evaluateTrackAtTime(track, currentTime)
    : { ...DEFAULT_KEYFRAME_VALUES };
  const currentEasing: EasingName = activeKf?.easing || 'ease-out';
  const bezier = EASING_PRESETS[currentEasing] || EASING_PRESETS['ease-out'];

  const handleMotionVal = (key: NumericKey, val: number) => {
    const nextValues: KeyframeValues = { ...currentValues, [key]: val };
    onUpsertKeyframe(motionNode ?? node, nextValues, currentEasing);
  };

  const styleGroups: [string, string[]][] = [
    ...(libSpec.quickClasses.variants ? ([['Variantes', libSpec.quickClasses.variants]] as [string, string[]][]) : []),
    ['Espaciado', libSpec.quickClasses.padding],
    ['Fondo', libSpec.quickClasses.background],
    ['Tipografía', libSpec.quickClasses.text],
    ['Bordes', libSpec.quickClasses.radius],
    ['Sombra', libSpec.quickClasses.shadow],
    ['Layout', libSpec.quickClasses.layout],
  ];

  return (
    <aside className="w-full h-full bg-studio-panel border-l border-studio-border flex flex-col select-none overflow-hidden">
      <div className="grid grid-cols-2 border-b border-studio-border text-xs font-medium">
        <button
          onClick={() => setTab('styles')}
          className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
            tab === 'styles' ? 'border-indigo-500 text-white bg-studio-elevated/40' : 'border-transparent text-slate-400'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Estilos ({libSpec.label.split(' ')[0]})
        </button>
        <button
          onClick={() => setTab('motion')}
          className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
            tab === 'motion' ? 'border-amber-400 text-white bg-studio-elevated/40' : 'border-transparent text-slate-400'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Animación
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        <div className="flex items-center justify-between bg-studio-bg px-2.5 py-2 rounded-lg border border-studio-border">
          <div>
            <span className="font-mono text-indigo-300">
              {node.directive ? 'Bloque' : `<${node.tag}>`}
            </span>
            <div className="text-[10px] text-slate-500 font-mono">id: {node.id}</div>
          </div>
          <button
            onClick={() => updateLayoutField({ x: 0, y: 0, rotate: 0, width: '', height: '' })}
            className="p-1.5 rounded bg-studio-elevated hover:bg-slate-700 text-slate-400 hover:text-white"
            title="Restablecer geometría (X, Y, W, H, Rotación)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {tab === 'styles' && (
          <>
            <div className="space-y-2 p-2.5 rounded-lg bg-studio-bg border border-studio-border">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Geometría en Lienzo
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">X (px)</span>
                  <NumberField
                    label="X"
                    value={Math.round(layoutT.x)}
                    onChange={(v) => updateLayoutField({ x: v ?? 0 })}
                    className="w-full"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Y (px)</span>
                  <NumberField
                    label="Y"
                    value={Math.round(layoutT.y)}
                    onChange={(v) => updateLayoutField({ y: v ?? 0 })}
                    className="w-full"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Rot (°)</span>
                  <NumberField
                    label="Rotación"
                    value={Math.round(layoutT.rotate)}
                    onChange={(v) => updateLayoutField({ rotate: v ?? 0 })}
                    className="w-full"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Ancho (px)</span>
                  <NumberField
                    label="Ancho"
                    value={widthVal ?? null}
                    onChange={(v) => updateLayoutField({ width: v === null ? '' : `${v}px` })}
                    allowEmpty
                    min={0}
                    placeholder="auto"
                    className="w-full"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Alto (px)</span>
                  <NumberField
                    label="Alto"
                    value={heightVal ?? null}
                    onChange={(v) => updateLayoutField({ height: v === null ? '' : `${v}px` })}
                    allowEmpty
                    min={0}
                    placeholder="auto"
                    className="w-full"
                  />
                </label>
              </div>
            </div>

            {node.tag !== 'input' && !node.directive && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-400">Contenido de texto</label>
                <input
                  type="text"
                  value={node.text}
                  onChange={(e) => onUpdateNode(node.id, (n) => ({ ...n, text: e.target.value }))}
                  className="w-full bg-studio-bg border border-studio-border rounded-md px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-400">
                Clases ({libSpec.label})
              </label>
              <textarea
                rows={3}
                value={node.classes}
                onChange={(e) => onUpdateNode(node.id, (n) => ({ ...n, classes: e.target.value }))}
                onBlur={() => {
                  const clean = dedupeClasses(node.classes);
                  if (clean !== node.classes) onUpdateNode(node.id, (n) => ({ ...n, classes: clean }));
                }}
                className="w-full bg-studio-bg border border-studio-border rounded-md px-2.5 py-1.5 font-mono text-[11px] text-indigo-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <p className="text-[10px] text-slate-500">
              Cada propiedad admite un solo valor: al elegir otro, reemplaza al anterior.
            </p>
            {(uiLib === 'tailwind' || uiLib === 'shadcn') && (
              <ColorPalette classes={node.classes} onPick={toggleClass} />
            )}
            {styleGroups.map(([groupLabel, options]) => (
              <div key={groupLabel} className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  {groupLabel}
                </div>
                <div className="flex flex-wrap gap-1">
                  {options.map((cls) => {
                    const active = cls
                      .split(/\s+/)
                      .every((t) => node.classes.split(/\s+/).includes(t));
                    return (
                      <button
                        key={cls}
                        onClick={() => toggleClass(cls)}
                        className={`px-2 py-1 rounded text-[10px] font-mono border transition ${
                          active
                            ? 'bg-indigo-600/30 border-indigo-400 text-indigo-200'
                            : 'bg-studio-bg border-studio-border text-slate-400 hover:text-white'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'motion' && (motionNode || !node.attrs['data-model3d']) && (
          <div className="space-y-4">
            {motionNode && <h3 className="text-[11px] font-semibold text-amber-300">Contenedor &lt;{motionNode.tag}&gt;</h3>}
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
              Editando en <span className="font-mono font-bold">{currentTime.toFixed(2)}s</span>.
              También puedes activar <strong>Modo Animación</strong> en el lienzo y arrastrar directamente el elemento.
            </div>

            {(
              [
                ['Posición X (px)', 'x', -300, 300, 1],
                ['Posición Y (px)', 'y', -300, 300, 1],
                ['Escala', 'scale', 0.1, 2.5, 0.05],
                ['Rotación (°)', 'rotate', -360, 360, 1],
                ['Opacidad', 'opacity', 0, 1, 0.05],
              ] as [string, NumericKey, number, number, number][]
            ).map(([label, key, min, max, step]) => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">{label}</span>
                  <NumberField
                    key={`${target.id}-${key}`}
                    label={label}
                    value={Number(currentValues[key])}
                    step={step}
                    min={key === 'opacity' || key === 'scale' ? 0 : undefined}
                    max={key === 'opacity' ? 1 : undefined}
                    onChange={(v) => v !== null && handleMotionVal(key, v)}
                    className="w-20 text-right"
                  />
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={currentValues[key]}
                  onChange={(e) => handleMotionVal(key, parseFloat(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>
            ))}

            <div className="space-y-2 p-2.5 rounded-lg bg-studio-bg border border-studio-border">
              {(
                [
                  ['color', 'Color de texto / icono'],
                  ['background', 'Color de fondo'],
                ] as ['color' | 'background', string][]
              ).map(([key, label]) => (
                <div key={key} className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={label}
                    value={toHex(currentValues[key], key === 'color' ? '#6366f1' : '#ffffff')}
                    onChange={(e) => onTrackColor(target, key, e.target.value)}
                    className="h-6 w-8 shrink-0 cursor-pointer bg-transparent"
                  />
                  <span className="flex-1 text-[11px] text-slate-300">{label}</span>
                  {currentValues[key] ? (
                    <button onClick={() => onTrackColor(target, key, null)} className="text-[10px] text-slate-400 hover:text-rose-300">
                      Quitar
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-500">sin animar</span>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">
                {target.tag === 'svg' ? 'Animaciones de icono' : 'Animaciones rápidas'} (reemplazan la pista)
              </div>
              <div className="flex flex-wrap gap-1">
                {ICON_ANIMATIONS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onApplyPreset(target, p.id)}
                    className="px-2 py-1 rounded text-[10px] border border-studio-border bg-studio-bg text-slate-300 hover:text-white hover:border-amber-400"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Retraso de pista (Delay)</span>
                <NumberField
                  key={`${target.id}-delay`}
                  label="Retraso en segundos"
                  value={track?.delay ?? 0}
                  step={0.05}
                  min={0}
                  onChange={(v) => v !== null && onUpdateTrackDelay(target.id, v)}
                  className="w-20 text-right"
                />
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={0.05}
                value={track?.delay ?? 0}
                onChange={(e) => onUpdateTrackDelay(target.id, parseFloat(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[11px] text-slate-400">Curva de aceleración (Easing)</label>
              <select
                value={currentEasing}
                onChange={(e) =>
                  onUpsertKeyframe(target, currentValues, e.target.value as EasingName)
                }
                className="w-full bg-studio-bg border border-studio-border rounded-md px-2 py-1.5 text-xs text-slate-100"
              >
                {EASING_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="bg-studio-bg border border-studio-border rounded-lg p-2 flex items-center justify-center">
                <svg viewBox="-10 -20 120 140" className="w-28 h-24">
                  <rect x="0" y="0" width="100" height="100" fill="none" stroke="#263044" strokeWidth="1" />
                  <line
                    x1="0"
                    y1="100"
                    x2={bezier.x1 * 100}
                    y2={(1 - bezier.y1) * 100}
                    stroke="#6366f1"
                    strokeDasharray="2 2"
                    strokeWidth="1.2"
                  />
                  <line
                    x1="100"
                    y1="0"
                    x2={bezier.x2 * 100}
                    y2={(1 - bezier.y2) * 100}
                    stroke="#6366f1"
                    strokeDasharray="2 2"
                    strokeWidth="1.2"
                  />
                  <path
                    d={`M 0 100 C ${bezier.x1 * 100} ${(1 - bezier.y1) * 100}, ${bezier.x2 * 100} ${(1 - bezier.y2) * 100}, 100 0`}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                  />
                  <circle cx={bezier.x1 * 100} cy={(1 - bezier.y1) * 100} r="3.5" fill="#818cf8" />
                  <circle cx={bezier.x2 * 100} cy={(1 - bezier.y2) * 100} r="3.5" fill="#818cf8" />
                </svg>
              </div>
            </div>

            <button
              onClick={() => onUpsertKeyframe(target, currentValues, currentEasing)}
              className="w-full py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Diamond className="w-3.5 h-3.5" />
              <span>Fijar Keyframe en {currentTime.toFixed(2)}s</span>
            </button>
          </div>
        )}

        {tab === 'motion' && (motionNode || node.attrs['data-model3d']) && (
          <div className={motionNode ? 'space-y-3 border-t border-studio-border pt-3' : ''}>
            {motionNode && <h3 className="text-[11px] font-semibold text-cyan-300">Elemento 3D</h3>}
            <Model3DMotion {...motion3d} currentTime={currentTime} />
          </div>
        )}
      </div>
    </aside>
  );
};
