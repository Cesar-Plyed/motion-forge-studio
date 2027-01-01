import { findNodeById } from '../engine/domParser';
import { LayoutFrame } from './LayoutFrame';
import { SVG_TAGS, svgProps } from '../engine/icons';
import React, { useEffect, useRef, useState } from 'react';
import { Model3DView } from './Model3DView';
import { Rig3DContext } from './Rig3DContext';
import { ScrollContext } from './ScrollContext';
import {
  Move,
  Sparkles,
  Grid,
  Sun,
  Moon,
  RotateCcw,
  Diamond,
  FastForward,
  Plus,
  Type,
  CopyPlus,
  Trash2,
  Box,
  Layout,
  MousePointerClick,
  TextCursorInput,
  AlertTriangle,
} from 'lucide-react';
import type {
  AnimationTrack,
  CanvasDragMode,
  CanvasNode,
  CanvasThemeMode,
  EasingName,
  FrameworkId,
  KeyframeValues,
  UiLibraryId,
} from '../types/studio';
import {
  MUI_RUNTIME_CSS,
  SHADCN_RUNTIME_CSS,
  STUDIO_CDN_GUARD_CSS,
  UI_LIBRARIES,
} from '../adapters/uiLibraries';
import {
  DEFAULT_KEYFRAME_VALUES,
  evaluateTrackAtTime,
  valuesToCssTransform,
} from '../engine/animator';
import {
  formatLayoutTransform,
  parseLayoutTransform,
  snapValue,
} from '../engine/transformUtils';
import type { PaletteItemType } from '../engine/presets';
import { ConfirmDialog, ContextMenu, type ContextMenuItem } from './ContextMenu';

import { canDrop, describeDrop, dropPosition, moveNode, type DropTarget } from '../engine/moveNode';
import { DropIndicator, type DropHint } from './DropIndicator';
import { BrowserFrame } from './BrowserFrame';

interface VisualCanvasProps {
  onMoveNode: (dragId: string, target: DropTarget) => void;
  nodes: CanvasNode[];
  selectedNodeId: string | null;
  uiLib: UiLibraryId;
  framework: FrameworkId;
  tracks: AnimationTrack[];
  currentTime: number;
  dragMode: CanvasDragMode;
  canvasTheme: CanvasThemeMode;
  onChangeDragMode: (mode: CanvasDragMode) => void;
  onChangeCanvasTheme: (theme: CanvasThemeMode) => void;
  onSelectNode: (id: string | null) => void;
  onUpdateNode: (nodeId: string, updater: (n: CanvasNode) => CanvasNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onUpsertKeyframe: (
    node: CanvasNode,
    values: KeyframeValues,
    easing: EasingName,
    explicitTime?: number
  ) => void;
  onExpandAnimation: (node: CanvasNode) => { endTime: number; duration: number };
  onDropPaletteItem: (type: PaletteItemType, targetParentId: string | null) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

// React only accepts a single string child for these; passing an array (handles,
// nested elements, text) throws and unmounts the whole app.
const TEXT_ONLY_TAGS = new Set(['title', 'script', 'style']);

// html/head/body can't live inside the canvas wrapper; render them as plain blocks so
// full documents still show their content.
const DOCUMENT_TAGS = new Set(['html', 'head', 'body']);

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

const HANDLE_POSITIONS: Record<ResizeHandle, React.CSSProperties> = {
  nw: { top: -5, left: -5 },
  n: { top: -5, left: '50%', transform: 'translateX(-50%)' },
  ne: { top: -5, right: -5 },
  e: { top: '50%', right: -5, transform: 'translateY(-50%)' },
  se: { bottom: -5, right: -5 },
  s: { bottom: -5, left: '50%', transform: 'translateX(-50%)' },
  sw: { bottom: -5, left: -5 },
  w: { top: '50%', left: -5, transform: 'translateY(-50%)' },
};

const CANVAS_ADD_ITEMS: { type: PaletteItemType; label: string; desc: string; icon: React.ReactNode }[] = [
  { type: 'container', label: 'Contenedor', desc: 'Div flexible', icon: <Box className="w-4 h-4 text-indigo-400" /> },
  { type: 'card', label: 'Tarjeta', desc: 'Bloque con título y texto', icon: <Layout className="w-4 h-4 text-violet-400" /> },
  { type: 'heading', label: 'Encabezado', desc: 'Título H3', icon: <Type className="w-4 h-4 text-cyan-400" /> },
  { type: 'text', label: 'Párrafo', desc: 'Texto editable', icon: <Type className="w-4 h-4 text-slate-400" /> },
  { type: 'button', label: 'Botón', desc: 'Acción clicable', icon: <MousePointerClick className="w-4 h-4 text-emerald-400" /> },
  { type: 'badge', label: 'Etiqueta', desc: 'Tag / Badge / Pill', icon: <Sparkles className="w-4 h-4 text-amber-400" /> },
  { type: 'input', label: 'Campo Input', desc: 'Entrada de formulario', icon: <TextCursorInput className="w-4 h-4 text-sky-400" /> },
  { type: 'alert', label: 'Alerta / Aviso', desc: 'Notification / Alert', icon: <AlertTriangle className="w-4 h-4 text-rose-400" /> },
];

export const VisualCanvas: React.FC<VisualCanvasProps> = ({
  nodes,
  selectedNodeId,
  uiLib,
  framework,
  tracks,
  currentTime,
  dragMode,
  canvasTheme,
  onChangeDragMode,
  onChangeCanvasTheme,
  onSelectNode,
  onUpdateNode,
  onDeleteNode,
  onDuplicateNode,
  onUpsertKeyframe,
  onExpandAnimation,
  onDropPaletteItem,
  onMoveNode,
}) => {
  const rig = React.useContext(Rig3DContext);
  const { effects: scrollEffects } = React.useContext(ScrollContext);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [hudText, setHudText] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; node: CanvasNode | null } | null>(
    null
  );
  const [pendingDeleteNode, setPendingDeleteNode] = useState<CanvasNode | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const toParentRef = useRef((x: number, y: number) => ({ x, y }));
  const [dropHint, setDropHint] = useState<DropHint | null>(null);

  /** Destino bajo el puntero al arrastrar una capa, ignorando la capa arrastrada. */
  const findDrop = (x: number, y: number, dragId: string): { target: DropTarget; hint: DropHint } | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const own = stage.querySelector(`[data-mf-drop="${CSS.escape(dragId)}"]`);
    const el = stage.ownerDocument
      .elementsFromPoint(x, y)
      .map((e) => e.closest<HTMLElement>('[data-mf-drop]'))
      .find((e) => e && stage.contains(e) && !own?.contains(e));
    if (!el) return null;

    const id = el.dataset.mfDrop!;
    const rect = el.getBoundingClientRect();
    const layout = el.parentElement ? getComputedStyle(el.parentElement) : null;
    const horizontal = !!layout && /flex/.test(layout.display) && layout.flexDirection.startsWith('row');
    const offset = horizontal ? x - rect.left : y - rect.top;
    const size = horizontal ? rect.width : rect.height;

    let position = dropPosition(offset / Math.max(1, size), canDrop(nodes, dragId, { id, position: 'inside' }));
    // Sobre un contenedor propio se sigue moviendo libre; solo sus bordes sacan la capa fuera.
    if (own && el.contains(own)) {
      if (offset > 6 && size - offset > 6) return null;
      position = offset <= 6 ? 'before' : 'after';
    }
    const target = { id, position };
    if (!canDrop(nodes, dragId, target)) return null;
    return { target, hint: { rect, position, horizontal, label: describeDrop(nodes, target) } };
  };
  const hudTimerRef = useRef<number | null>(null);

  const flashHud = (msg: string, ms = 2200) => {
    setHudText(msg);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudText(null), ms);
  };

  useEffect(() => {
    const cdnId = 'mf-ui-cdn-css';
    const guardId = 'mf-studio-guard-css';
    const existingCdn = document.getElementById(cdnId);
    const existingGuard = document.getElementById(guardId);
    const spec = UI_LIBRARIES[uiLib];

    if ((uiLib === 'bootstrap' || uiLib === 'bulma') && spec.previewCdnCss) {
      if (existingCdn && existingCdn.getAttribute('href') !== spec.previewCdnCss) {
        existingCdn.setAttribute('href', spec.previewCdnCss);
      } else if (!existingCdn) {
        const link = document.createElement('link');
        link.id = cdnId;
        link.rel = 'stylesheet';
        link.href = spec.previewCdnCss;
        document.head.appendChild(link);
      }
      if (!existingGuard) {
        const style = document.createElement('style');
        style.id = guardId;
        style.textContent = STUDIO_CDN_GUARD_CSS;
        document.head.appendChild(style);
      }
    } else {
      existingCdn?.remove();
      existingGuard?.remove();
    }
  }, [uiLib]);

  const trackMap = new Map<string, AnimationTrack>();
  for (const t of tracks) {
    trackMap.set(t.nodeId, t);
  }

  const triggerExpandAnimation = (node: CanvasNode) => {
    onSelectNode(node.id);
    const res = onExpandAnimation(node);
    flashHud(
      `Animación expandida en <${node.tag}> • Nuevo nodo final en t=${res.endTime.toFixed(2)}s (Duración: ${res.duration.toFixed(1)}s)`,
      2600
    );
  };

  const handleElementMouseDown = (e: React.MouseEvent, node: CanvasNode) => {
    const win = (e.view ?? window) as unknown as Window;
    // Middle click (button === 1): expand animation adding a final keyframe node
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      triggerExpandAnimation(node);
      return;
    }

    if (e.button !== 0 || editingTextId === node.id) return;
    e.stopPropagation();
    onSelectNode(node.id);

    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    if (dragMode === 'motion') {
      const track = trackMap.get(node.id);
      const baseVals: KeyframeValues = track
        ? evaluateTrackAtTime(track, currentTime)
        : { ...DEFAULT_KEYFRAME_VALUES };

      const onMove = (ev: MouseEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        moved = true;
        const nextX = snapValue(baseVals.x + dx, 8, snapToGrid);
        const nextY = snapValue(baseVals.y + dy, 8, snapToGrid);
        setHudText(`Keyframe t=${currentTime.toFixed(2)}s • X: ${nextX}px, Y: ${nextY}px`);
        onUpsertKeyframe(node, { ...baseVals, x: nextX, y: nextY }, 'ease-out');
      };

      const onUp = () => {
        setHudText(null);
        win.removeEventListener('mousemove', onMove);
        win.removeEventListener('mouseup', onUp);
      };
      win.addEventListener('mousemove', onMove);
      win.addEventListener('mouseup', onUp);
      return;
    }

    const initialTransform = parseLayoutTransform(node.inlineStyle.transform);

    let drop: DropTarget | null = null;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;

      // Con Alt se mueve libremente sin cambiar de capa.
      const found = ev.altKey ? null : findDrop(ev.clientX, ev.clientY, node.id);
      drop = found?.target ?? null;
      setDropHint(found?.hint ?? null);

      const nextX = snapValue(initialTransform.x + dx, 8, snapToGrid);
      const nextY = snapValue(initialTransform.y + dy, 8, snapToGrid);
      const formatted = formatLayoutTransform({
        x: nextX,
        y: nextY,
        rotate: initialTransform.rotate,
      });

      setHudText(`Diseño • X: ${nextX}px, Y: ${nextY}px`);
      onUpdateNode(node.id, (n) => {
        const nextStyle = { ...n.inlineStyle };
        if (formatted) nextStyle.transform = formatted;
        else delete nextStyle.transform;
        return { ...n, inlineStyle: nextStyle };
      });
    };

    const onUp = () => {
      setHudText(null);
      win.removeEventListener('mousemove', onMove);
      win.removeEventListener('mouseup', onUp);
      setDropHint(null);
      if (drop) onMoveNode(node.id, drop);
    };

    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
  };

  const startResize = (
    e: React.MouseEvent,
    node: CanvasNode,
    handle: ResizeHandle
  ) => {
    const win = (e.view ?? window) as unknown as Window;
    e.stopPropagation();
    e.preventDefault();

    const targetEl = stageRef.current?.querySelector(
      `[data-mf-id="${CSS.escape(node.id)}"]`
    ) as HTMLElement | null;
    const rect = targetEl?.getBoundingClientRect();
    const startW = rect ? rect.width : 180;
    const startH = rect ? rect.height : 60;
    const startX = e.clientX;
    const startY = e.clientY;

    if (dragMode === 'motion') {
      const track = trackMap.get(node.id);
      const baseVals: KeyframeValues = track
        ? evaluateTrackAtTime(track, currentTime)
        : { ...DEFAULT_KEYFRAME_VALUES };

      const onMove = (ev: MouseEvent) => {
        const dx = ev.clientX - startX;
        const sign = handle.includes('w') ? -1 : 1;
        const scaleDelta = (dx * sign) / Math.max(80, startW);
        const nextScale = Number(Math.max(0.15, Math.min(3, baseVals.scale + scaleDelta)).toFixed(2));
        setHudText(`Keyframe Escala • ${nextScale}x`);
        onUpsertKeyframe(node, { ...baseVals, scale: nextScale }, 'ease-out');
      };
      const onUp = () => {
        setHudText(null);
        win.removeEventListener('mousemove', onMove);
        win.removeEventListener('mouseup', onUp);
      };
      win.addEventListener('mousemove', onMove);
      win.addEventListener('mouseup', onUp);
      return;
    }

    const initialTransform = parseLayoutTransform(node.inlineStyle.transform);

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let nextW = startW;
      let nextH = startH;
      let nextTX = initialTransform.x;
      let nextTY = initialTransform.y;

      if (handle.includes('e')) nextW = Math.max(32, startW + dx);
      if (handle.includes('s')) nextH = Math.max(24, startH + dy);
      if (handle.includes('w')) {
        nextW = Math.max(32, startW - dx);
        nextTX = initialTransform.x + (startW - nextW);
      }
      if (handle.includes('n')) {
        nextH = Math.max(24, startH - dy);
        nextTY = initialTransform.y + (startH - nextH);
      }

      const finalW = snapValue(nextW, 8, snapToGrid);
      const finalH = snapValue(nextH, 8, snapToGrid);
      const formattedTransform = formatLayoutTransform({
        x: snapValue(nextTX, 8, snapToGrid),
        y: snapValue(nextTY, 8, snapToGrid),
        rotate: initialTransform.rotate,
      });

      setHudText(`Tamaño • ${finalW}px × ${finalH}px`);
      onUpdateNode(node.id, (n) => {
        const nextStyle = { ...n.inlineStyle };
        if (handle.includes('e') || handle.includes('w')) {
          nextStyle.width = `${finalW}px`;
          nextStyle['max-width'] = 'none';
        }
        if (handle.includes('n') || handle.includes('s')) {
          nextStyle.height = `${finalH}px`;
        }
        if (formattedTransform) nextStyle.transform = formattedTransform;
        return { ...n, inlineStyle: nextStyle };
      });
    };

    const onUp = () => {
      setHudText(null);
      win.removeEventListener('mousemove', onMove);
      win.removeEventListener('mouseup', onUp);
    };
    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
  };

  const startRotate = (e: React.MouseEvent, node: CanvasNode) => {
    const win = (e.view ?? window) as unknown as Window;
    e.stopPropagation();
    e.preventDefault();

    const targetEl = stageRef.current?.querySelector(
      `[data-mf-id="${CSS.escape(node.id)}"]`
    ) as HTMLElement | null;
    const rect = targetEl?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : e.clientX;
    const cy = rect ? rect.top + rect.height / 2 : e.clientY;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);

    if (dragMode === 'motion') {
      const track = trackMap.get(node.id);
      const baseVals: KeyframeValues = track
        ? evaluateTrackAtTime(track, currentTime)
        : { ...DEFAULT_KEYFRAME_VALUES };

      const onMove = (ev: MouseEvent) => {
        const currentAngle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI);
        const delta = currentAngle - startAngle;
        const nextRot = snapValue(baseVals.rotate + delta, 5, snapToGrid);
        setHudText(`Keyframe Rotación • ${nextRot}°`);
        onUpsertKeyframe(node, { ...baseVals, rotate: nextRot }, 'ease-out');
      };
      const onUp = () => {
        setHudText(null);
        win.removeEventListener('mousemove', onMove);
        win.removeEventListener('mouseup', onUp);
      };
      win.addEventListener('mousemove', onMove);
      win.addEventListener('mouseup', onUp);
      return;
    }

    const initialTransform = parseLayoutTransform(node.inlineStyle.transform);

    const onMove = (ev: MouseEvent) => {
      const currentAngle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI);
      const delta = currentAngle - startAngle;
      const nextRot = snapValue(initialTransform.rotate + delta, 5, snapToGrid);
      const formatted = formatLayoutTransform({
        x: initialTransform.x,
        y: initialTransform.y,
        rotate: nextRot,
      });
      setHudText(`Rotación • ${nextRot}°`);
      onUpdateNode(node.id, (n) => {
        const nextStyle = { ...n.inlineStyle };
        if (formatted) nextStyle.transform = formatted;
        else delete nextStyle.transform;
        return { ...n, inlineStyle: nextStyle };
      });
    };

    const onUp = () => {
      setHudText(null);
      win.removeEventListener('mousemove', onMove);
      win.removeEventListener('mouseup', onUp);
    };
    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
  };

  const resetNodeTransform = (nodeId: string) => {
    onUpdateNode(nodeId, (n) => {
      const nextStyle = { ...n.inlineStyle };
      delete nextStyle.transform;
      delete nextStyle.width;
      delete nextStyle.height;
      delete nextStyle['max-width'];
      return { ...n, inlineStyle: nextStyle };
    });
  };

  const handleStageDragOver = (e: React.DragEvent, targetId: string | null) => {
    if (e.dataTransfer.types.includes('application/x-mf-palette')) {
      e.preventDefault();
      e.stopPropagation();
      setDropTargetId(targetId);
    }
  };

  const handleStageDrop = (e: React.DragEvent, targetId: string | null) => {
    const paletteType = e.dataTransfer.getData('application/x-mf-palette') as PaletteItemType;
    if (paletteType) {
      e.preventDefault();
      e.stopPropagation();
      setDropTargetId(null);
      onDropPaletteItem(paletteType, targetId);
    }
  };

  const openCanvasContextMenu = (e: React.MouseEvent, node: CanvasNode | null) => {
    e.preventDefault();
    e.stopPropagation();
    if (node) {
      onSelectNode(node.id);
    }
    setCtxMenu({ ...toParentRef.current(e.clientX, e.clientY), node });
  };

  const buildCanvasMenuItems = (): ContextMenuItem[] => {
    const target = ctxMenu?.node ?? null;

    const addSubmenu = (parentId: string | null): ContextMenuItem[] =>
      CANVAS_ADD_ITEMS.map((item) => ({
        id: `canvas-add-${item.type}-${parentId ?? 'root'}`,
        label: item.label,
        description: item.desc,
        icon: item.icon,
        onClick: () => onDropPaletteItem(item.type, parentId),
      }));

    if (!target) {
      return [
        {
          id: 'canvas-add-root',
          label: 'Agregar bloque en el lienzo',
          description: 'Inserta un componente visual sin usar el menú lateral',
          icon: <Plus className="w-4 h-4 text-indigo-400" />,
          children: addSubmenu(null),
        },
        {
          id: 'canvas-toggle-mode',
          label:
            dragMode === 'layout'
              ? 'Cambiar a Modo Animación'
              : 'Cambiar a Modo Diseño',
          description:
            dragMode === 'layout'
              ? 'Arrastrar elementos grabará keyframes'
              : 'Arrastrar elementos editará posición y tamaño',
          icon: <Sparkles className="w-4 h-4 text-amber-400" />,
          separatorBefore: true,
          onClick: () => onChangeDragMode(dragMode === 'layout' ? 'motion' : 'layout'),
        },
        {
          id: 'canvas-toggle-theme',
          label: canvasTheme === 'dark' ? 'Emular tema claro' : 'Emular tema oscuro',
          icon: canvasTheme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-300" />,
          onClick: () => onChangeCanvasTheme(canvasTheme === 'dark' ? 'light' : 'dark'),
        },
        {
          id: 'canvas-toggle-snap',
          label: snapToGrid ? 'Desactivar ajuste Snap 8px' : 'Activar ajuste Snap 8px',
          icon: <Grid className="w-4 h-4 text-slate-400" />,
          onClick: () => setSnapToGrid((s) => !s),
        },
      ];
    }

    const track = trackMap.get(target.id);
    const currentVals: KeyframeValues = track
      ? evaluateTrackAtTime(track, currentTime)
      : { ...DEFAULT_KEYFRAME_VALUES };
    const canHaveChildren = !VOID_TAGS.has(target.tag);

    return [
      {
        id: 'canvas-add-keyframe',
        label: `Agregar / Fijar Keyframe en t=${currentTime.toFixed(2)}s`,
        description: 'Crea un nodo de animación en el segundo actual del timeline',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        onClick: () => {
          onUpsertKeyframe(target, currentVals, 'ease-out', currentTime);
          flashHud(`Keyframe fijado en <${target.tag}> • t=${currentTime.toFixed(2)}s`);
        },
      },
      {
        id: 'canvas-expand-anim',
        label: 'Expandir animación (nodo final)',
        description: 'Agrega un keyframe final +1.0s y amplía la duración',
        shortcut: 'Click Rueda',
        icon: <FastForward className="w-4 h-4 text-emerald-400" />,
        onClick: () => triggerExpandAnimation(target),
      },
      {
        id: 'canvas-add-inside',
        label: canHaveChildren ? 'Agregar bloque dentro' : 'Agregar bloque en el lienzo',
        description: canHaveChildren
          ? `Inserta un hijo dentro de <${target.tag}>`
          : 'Inserta un nuevo bloque en el nivel principal',
        icon: <Plus className="w-4 h-4 text-indigo-400" />,
        separatorBefore: true,
        children: addSubmenu(canHaveChildren ? target.id : null),
      },
      {
        id: 'canvas-edit-text',
        label: 'Editar texto directamente',
        description: 'Activa la edición inline en el lienzo',
        icon: <Type className="w-4 h-4 text-cyan-400" />,
        disabled: target.children.length > 0 || VOID_TAGS.has(target.tag),
        onClick: () => setEditingTextId(target.id),
      },
      {
        id: 'canvas-duplicate',
        label: 'Duplicar elemento',
        icon: <CopyPlus className="w-4 h-4 text-sky-400" />,
        onClick: () => onDuplicateNode(target.id),
      },
      {
        id: 'canvas-reset-geom',
        label: 'Restablecer posición, tamaño y rotación',
        icon: <RotateCcw className="w-4 h-4 text-slate-400" />,
        separatorBefore: true,
        onClick: () => resetNodeTransform(target.id),
      },
      {
        id: 'canvas-delete-elem',
        label: 'Eliminar elemento...',
        description: 'Abre confirmación antes de borrar',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        separatorBefore: true,
        onClick: () => setPendingDeleteNode(target),
      },
    ];
  };

  const renderHandles = (node: CanvasNode) => {
    const accent = dragMode === 'motion' ? '#f59e0b' : '#6366f1';
    const handles: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

    return (
      <>
        <span
          style={{
            position: 'absolute',
            top: '-22px',
            left: '0px',
            fontSize: '10px',
            lineHeight: '14px',
            padding: '2px 7px',
            background: accent,
            color: dragMode === 'motion' ? '#0f172a' : '#fff',
            fontWeight: 700,
            borderRadius: '4px 4px 0 0',
            fontFamily: 'monospace',
            pointerEvents: 'none',
            zIndex: 50,
            whiteSpace: 'nowrap',
          }}
        >
          &lt;{node.tag}&gt; #{node.id}
        </span>

        <div
          onMouseDown={(e) => startRotate(e, node)}
          title="Arrastra para rotar"
          style={{
            position: 'absolute',
            top: '-28px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '12px',
            height: '12px',
            borderRadius: '9999px',
            background: '#ffffff',
            border: `2px solid ${accent}`,
            cursor: 'grab',
            zIndex: 55,
            boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '-16px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '1px',
            height: '16px',
            background: accent,
            pointerEvents: 'none',
            zIndex: 49,
          }}
        />

        {handles.map((h) => (
          <div
            key={h}
            onMouseDown={(e) => startResize(e, node, h)}
            title={dragMode === 'motion' ? 'Escalar keyframe' : `Redimensionar (${h.toUpperCase()})`}
            style={{
              position: 'absolute',
              width: '9px',
              height: '9px',
              background: '#ffffff',
              border: `2px solid ${accent}`,
              borderRadius: '2px',
              cursor: HANDLE_CURSORS[h],
              zIndex: 55,
              boxShadow: '0 1px 4px rgba(0,0,0,0.45)',
              ...HANDLE_POSITIONS[h],
            }}
          />
        ))}
      </>
    );
  };

  const renderNode = (node: CanvasNode): React.ReactNode => {
    const isSelected = node.id === selectedNodeId;
    const isDropOver = dropTargetId === node.id;
    const track = trackMap.get(node.id);

    const inlineReactStyle: Record<string, string> = {};
    for (const [k, v] of Object.entries(node.inlineStyle)) {
      const camel = k.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      inlineReactStyle[camel] = v;
    }

    let finalTransform = inlineReactStyle.transform || '';
    let animOpacity: number | undefined;
    const animPaint: React.CSSProperties = {};
    if (track) {
      const vals = evaluateTrackAtTime(track, currentTime);
      const animT = valuesToCssTransform(vals);
      finalTransform = finalTransform ? `${finalTransform} ${animT}` : animT;
      animOpacity = vals.opacity;
      if (vals.color) animPaint.color = vals.color;
      if (vals.background) Object.assign(animPaint, { backgroundImage: 'none', backgroundColor: vals.background });
    }

    const accentColor = dragMode === 'motion' ? '#f59e0b' : '#6366f1';

    if (node.directive) {
      const [firstLine, ...rest] = node.directive.split('\n');
      const hasBody = rest.length > 0;
      return (
        <div
          key={node.id}
          data-mf-id={node.id}
          data-mf-drop={node.id}
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.button === 0) onSelectNode(node.id);
          }}
          onContextMenu={(e) => openCanvasContextMenu(e, node)}
          title={node.directive}
          style={{
            outline: isSelected ? `2px solid ${accentColor}` : undefined,
            outlineOffset: isSelected ? '2px' : undefined,
          }}
          className="relative flex w-full max-w-3xl items-center gap-2 rounded-md border border-dashed border-violet-500/40 bg-violet-500/5 px-2.5 py-1 font-mono text-[11px] text-violet-200/90"
        >
          <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-violet-300/80">
            Bloque
          </span>
          <span className="truncate">{firstLine}</span>
          {hasBody && (
            <span className="shrink-0 text-[10px] text-violet-300/50">…{rest.length} líneas</span>
          )}
        </div>
      );
    }

    const combinedStyle: React.CSSProperties = {
      ...inlineReactStyle,
      ...animPaint,
      transform: finalTransform || undefined,
      opacity: animOpacity !== undefined ? animOpacity : inlineReactStyle.opacity,
      willChange: track ? 'transform, opacity' : undefined,
      // Sin transiciones CSS: el color del lienzo debe coincidir con el cabezal.
      transition: track ? 'none' : undefined,
      outline: isDropOver
        ? '2px dashed #10b981'
        : isSelected
        ? `2px solid ${accentColor}`
        : undefined,
      outlineOffset: isSelected ? '2px' : undefined,
      position: (inlineReactStyle.position as React.CSSProperties['position']) || 'relative',
      cursor: editingTextId === node.id ? 'text' : 'move',
      userSelect: editingTextId === node.id ? 'text' : 'none',
    };

    const Tag = (DOCUMENT_TAGS.has(node.tag) || !/^[a-z][a-z0-9._:-]*$/i.test(node.tag) ? 'div' : node.tag) as React.ElementType;

    if (node.tag === 'svg') {
      const shape = (c: CanvasNode): React.ReactNode =>
        SVG_TAGS.has(c.tag)
          ? React.createElement(c.tag, { key: c.id, className: c.classes || undefined, ...svgProps(c.attrs) }, ...c.children.map(shape))
          : null;
      return (
        <span
          key={node.id}
          data-mf-drop={node.id}
          onMouseDown={(e) => handleElementMouseDown(e, node)}
          onContextMenu={(e) => openCanvasContextMenu(e, node)}
          style={{ position: 'relative', display: 'inline-block', width: 'fit-content', lineHeight: 0, cursor: 'move', transform: finalTransform || undefined, opacity: combinedStyle.opacity, outline: combinedStyle.outline, outlineOffset: combinedStyle.outlineOffset }}
        >
          {isSelected && renderHandles(node)}
          <svg
            data-mf-id={node.id}
            className={node.classes}
            {...svgProps(node.attrs)}
            style={{ ...inlineReactStyle, transform: undefined, ...animPaint, transition: track ? 'none' : undefined }}
          >
            {node.children.map(shape)}
          </svg>
        </span>
      );
    }

    if (VOID_TAGS.has(node.tag)) {
      return (
        <div
          key={node.id}
          data-mf-drop={node.id}
          onMouseDown={(e) => handleElementMouseDown(e, node)}
          onAuxClick={(e) => {
            if (e.button === 1) e.preventDefault();
          }}
          onContextMenu={(e) => openCanvasContextMenu(e, node)}
          style={{
            position: 'relative',
            display: 'inline-block',
            outline: isSelected ? `2px solid ${accentColor}` : undefined,
            outlineOffset: isSelected ? '2px' : undefined,
            transform: finalTransform || undefined,
            opacity: animOpacity,
            ...animPaint,
            width: inlineReactStyle.width,
          }}
        >
          {isSelected && renderHandles(node)}
          <Tag
            data-mf-id={node.id}
            className={node.classes}
            placeholder={node.attrs.placeholder}
            type={node.attrs.type}
            readOnly
            style={{ pointerEvents: 'none', width: '100%', height: inlineReactStyle.height }}
          />
        </div>
      );
    }

    const isEditing = editingTextId === node.id;
    const isTextOnly = TEXT_ONLY_TAGS.has(node.tag);

    // <textarea> must have zero children: React rejects both children and defaultValue.
    if (node.tag === 'textarea') {
      return (
        <Tag
          key={node.id}
          data-mf-id={node.id}
          data-mf-drop={node.id}
          className={node.classes}
          style={combinedStyle}
          defaultValue={node.text}
          onMouseDown={(e: React.MouseEvent) => handleElementMouseDown(e, node)}
          onContextMenu={(e: React.MouseEvent) => openCanvasContextMenu(e, node)}
        />
      );
    }

    return (
      <Tag
        key={node.id}
        data-mf-id={node.id}
        data-mf-drop={node.id}
        className={node.classes}
        style={combinedStyle}
        onMouseDown={(e: React.MouseEvent) => handleElementMouseDown(e, node)}
        onAuxClick={(e: React.MouseEvent) => {
          if (e.button === 1) e.preventDefault();
        }}
        onContextMenu={(e: React.MouseEvent) => openCanvasContextMenu(e, node)}
        onDoubleClick={(e: React.MouseEvent) => {
          if (node.children.length === 0) {
            e.stopPropagation();
            setEditingTextId(node.id);
          }
        }}
        onDragOver={(e: React.DragEvent) => handleStageDragOver(e, node.id)}
        onDrop={(e: React.DragEvent) => handleStageDrop(e, node.id)}
      >
        {isSelected && !isTextOnly && renderHandles(node)}

        {isTextOnly ? (
          // <title>/<script>/<style> take exactly one string child.
          node.text || ''
        ) : isEditing ? (
          <input
            autoFocus
            value={node.text}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) =>
              onUpdateNode(node.id, (n) => ({ ...n, text: e.target.value }))
            }
            onBlur={() => setEditingTextId(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') setEditingTextId(null);
            }}
            className="bg-transparent border-b border-indigo-400 outline-none text-inherit font-inherit w-full"
          />
        ) : (
          node.attrs['data-model3d'] ? (
            <Model3DView
              url={node.attrs['data-model3d']}
              format={node.attrs['data-format']}
              rigTracks={!rig.target || rig.target === node.attrs['data-model3d'] ? rig.rigTracks : undefined}
              time={rig.time}
              spin={scrollEffects.filter((e) => e.nodeId === node.id).map((e) => ({ axis: e.axis ?? 'y', degrees: 360 * (e.turns ?? 1) * e.speed }))[0]}
            />
          ) : (
            node.text || null
          )
        )}

        {!isTextOnly && node.children.map((child) => renderNode(child))}
      </Tag>
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0a0c10] overflow-hidden relative">

      <div className="h-9 px-3 bg-studio-panel/90 border-b border-studio-border flex items-center justify-between gap-2 text-[11px] text-slate-300 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              dragMode === 'motion' ? 'bg-amber-400' : 'bg-indigo-500'
            }`}
          />
          <span className="font-medium">{UI_LIBRARIES[uiLib].label}</span>

          <div className="h-4 w-px bg-studio-border mx-1" />

          <div className="flex items-center bg-studio-bg rounded-md p-0.5 border border-studio-border">
            <button
              onClick={() => onChangeDragMode('layout')}
              className={`px-2 py-0.5 rounded text-[10px] flex items-center gap-1 transition ${
                dragMode === 'layout'
                  ? 'bg-indigo-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Arrastrar/redimensionar edita posición y tamaño del diseño"
            >
              <Move className="w-3 h-3" />
              Diseño
            </button>
            <button
              onClick={() => onChangeDragMode('motion')}
              className={`px-2 py-0.5 rounded text-[10px] flex items-center gap-1 transition ${
                dragMode === 'motion'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Arrastrar/rotar/escalar graba keyframes • Click rueda = expandir animación"
            >
              <Sparkles className="w-3 h-3" />
              Animación
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setSnapToGrid((s) => !s)}
            className={`px-2 py-0.5 rounded text-[10px] border flex items-center gap-1 transition ${
              snapToGrid
                ? 'bg-indigo-600/25 border-indigo-500/40 text-indigo-200'
                : 'bg-studio-bg border-studio-border text-slate-400'
            }`}
            title="Ajuste magnético a cuadrícula de 8px"
          >
            <Grid className="w-3 h-3" />
            Snap 8px
          </button>

          {selectedNodeId && (
            <button
              onClick={() => resetNodeTransform(selectedNodeId)}
              className="px-1.5 py-0.5 rounded text-[10px] bg-studio-bg border border-studio-border text-slate-400 hover:text-white flex items-center gap-1"
              title="Restablecer posición, tamaño y rotación del elemento seleccionado"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}

          <span className="font-mono text-[10px] text-slate-500 ml-1">
            t={currentTime.toFixed(2)}s
          </span>
        </div>
      </div>

      {hudText && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1 rounded-full bg-slate-900/95 border border-indigo-500/60 text-xs font-mono text-white shadow-xl pointer-events-none">
          {hudText}
        </div>
      )}

      <BrowserFrame theme={canvasTheme} onChangeTheme={onChangeCanvasTheme} tailwind={uiLib === 'tailwind'}>
        {(toParent) => {
          toParentRef.current = toParent;
          return (
          <>
      {uiLib === 'mui' && <style>{MUI_RUNTIME_CSS}</style>}
      {uiLib === 'shadcn' && <style>{SHADCN_RUNTIME_CSS}</style>}
      <DropIndicator hint={dropHint} container={stageRef.current?.ownerDocument.body} />
      <div
        ref={stageRef}
        data-theme={canvasTheme}
        onDragEnd={() => setDropTargetId(null)}
        onMouseDown={(e) => {
          if (e.button === 0) {
            setEditingTextId(null);
            onSelectNode(null);
          }
        }}
        onContextMenu={(e) => openCanvasContextMenu(e, null)}
        onDragOver={(e) => handleStageDragOver(e, null)}
        onDragLeave={() => setDropTargetId(null)}
        onDrop={(e) => handleStageDrop(e, null)}
        className={`mf-canvas-stage mf-theme-${canvasTheme} min-h-screen`}
      >
        <div>
          <LayoutFrame framework={framework} selected={selectedNodeId ? findNodeById(nodes, selectedNodeId) : null}>
          {nodes.length === 0 ? (
            <div className="text-slate-500 text-sm border border-dashed border-slate-600 rounded-xl p-10 text-center">
                              <>
                  El lienzo está vacío. Haz <strong>clic derecho</strong> aquí para agregar bloques o
                  escríbelos en el editor.
                </>
            </div>
          ) : (
            nodes.map((n) => renderNode(n))
          )}
          </LayoutFrame>
        </div>
      </div>

          </>
          );
        }}
      </BrowserFrame>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          title={
            ctxMenu.node
              ? ctxMenu.node.directive
                ? `Bloque: ${ctxMenu.node.directive.split('\n')[0]}`
                : `Elemento <${ctxMenu.node.tag}> #${ctxMenu.node.id}`
              : 'Lienzo de Diseño y Animación'
          }
          items={buildCanvasMenuItems()}
          onClose={() => setCtxMenu(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteNode)}
        title="Confirmar eliminación de elemento"
        message={
          pendingDeleteNode
            ? `¿Deseas eliminar <${pendingDeleteNode.tag}> del lienzo?`
            : ''
        }
        details={pendingDeleteNode ? `id="${pendingDeleteNode.id}"` : undefined}
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        onConfirm={() => {
          if (pendingDeleteNode) {
            onDeleteNode(pendingDeleteNode.id);
          }
          setPendingDeleteNode(null);
        }}
        onCancel={() => setPendingDeleteNode(null)}
      />
    </div>
  );
};
