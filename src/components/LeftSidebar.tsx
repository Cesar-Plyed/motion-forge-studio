import { ICONS, iconNode, svgFromText } from '../engine/icons';
import React, { useState } from 'react';
import {
  Layers,
  Plus,
  FileCode,
  GripVertical,
  Trash2,
  Sparkles,
  Box,
  Type,
  MousePointerClick,
  Layout,
  FolderOpen,
  TextCursorInput,
  AlertTriangle,
  CopyPlus,
  ArrowUp,
  ArrowDown,
  Diamond,
  MoreVertical,
} from 'lucide-react';
import type { CanvasNode, ProjectInfo } from '../types/studio';
import type { PaletteItemType } from '../engine/presets';
import { ConfirmDialog, ContextMenu, type ContextMenuItem } from './ContextMenu';

import { canDrop, describeDrop, dropPosition, moveNode, type DropTarget } from '../engine/moveNode';
import { DropIndicator, type DropHint } from './DropIndicator';

import { NewFileForm, type NewFileKind } from './NewFileForm';

interface LeftSidebarProps {
  onCreateFile: (kind: NewFileKind, name: string) => Promise<void>;
  nodes: CanvasNode[];
  selectedNodeId: string | null;
  animatedNodeIds: Set<string>;
  currentTime: number;
  project: ProjectInfo | null;
  activeFilePath: string | null;
  onSelectNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
  onDuplicateNode: (id: string) => void;
  onMoveNode: (dragId: string, target: DropTarget) => void;
  onMoveNodeOffset: (id: string, offset: -1 | 1) => void;
  onAddPaletteItem: (type: PaletteItemType, explicitParentId?: string | null) => void;
  onAddTrackForNode: (node: CanvasNode) => void;
  onFixKeyframeForNode: (node: CanvasNode) => void;
  onOpenProjectFile: (relativePath: string) => void;
  onOpenProjectModal: () => void;
  onAddIcon: (icon: CanvasNode) => void;
}

const PALETTE_ITEMS: { type: PaletteItemType; label: string; desc: string; icon: React.ReactNode }[] = [
  { type: 'container', label: 'Contenedor', desc: 'Div flexible para agrupar elementos', icon: <Box className="w-4 h-4 text-indigo-400" /> },
  { type: 'card', label: 'Tarjeta', desc: 'Bloque con título y párrafo', icon: <Layout className="w-4 h-4 text-violet-400" /> },
  { type: 'heading', label: 'Encabezado', desc: 'Título principal H3', icon: <Type className="w-4 h-4 text-cyan-400" /> },
  { type: 'text', label: 'Párrafo', desc: 'Texto editable en el lienzo', icon: <Type className="w-4 h-4 text-slate-400" /> },
  { type: 'button', label: 'Botón', desc: 'Acción clicable', icon: <MousePointerClick className="w-4 h-4 text-emerald-400" /> },
  { type: 'badge', label: 'Etiqueta', desc: 'Tag / Badge / Pill', icon: <Sparkles className="w-4 h-4 text-amber-400" /> },
  { type: 'input', label: 'Campo Input', desc: 'Entrada de formulario', icon: <TextCursorInput className="w-4 h-4 text-sky-400" /> },
  { type: 'alert', label: 'Alerta / Aviso', desc: 'Notification / Alert', icon: <AlertTriangle className="w-4 h-4 text-rose-400" /> },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  onCreateFile,
  nodes,
  selectedNodeId,
  animatedNodeIds,
  currentTime,
  project,
  activeFilePath,
  onSelectNode,
  onDeleteNode,
  onDuplicateNode,
  onMoveNode,
  onMoveNodeOffset,
  onAddPaletteItem,
  onAddTrackForNode,
  onFixKeyframeForNode,
  onOpenProjectFile,
  onOpenProjectModal,
  onAddIcon,
}) => {
  const [tab, setTab] = useState<'layers' | 'add' | 'files'>('layers');
  const [svgText, setSvgText] = useState('');
  React.useEffect(() => {
    if (project) setTab('files');
  }, [project]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<DropHint | null>(null);

  const rowDrop = (e: React.DragEvent, id: string): DropTarget | null => {
    if (!draggedId) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const canNest = canDrop(nodes, draggedId, { id, position: 'inside' });
    const target = { id, position: dropPosition((e.clientY - rect.top) / rect.height, canNest) };
    return canDrop(nodes, draggedId, target) ? target : null;
  };

  const endDrag = () => {
    setDraggedId(null);
    setDropHint(null);
  };

  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    node: CanvasNode | null;
  } | null>(null);

  const [pendingDeleteNode, setPendingDeleteNode] = useState<CanvasNode | null>(null);

  const requestDeleteWithConfirm = (node: CanvasNode) => {
    setPendingDeleteNode(node);
  };

  const openContextForNode = (e: React.MouseEvent, node: CanvasNode | null) => {
    e.preventDefault();
    e.stopPropagation();
    if (node) {
      onSelectNode(node.id);
    }
    setCtxMenu({ x: e.clientX, y: e.clientY, node });
  };

  const buildAddSubmenu = (parentId: string | null): ContextMenuItem[] =>
    PALETTE_ITEMS.map((item) => ({
      id: `add-${item.type}-${parentId ?? 'root'}`,
      label: item.label,
      description: item.desc,
      icon: item.icon,
      onClick: () => onAddPaletteItem(item.type, parentId),
    }));

  const buildMenuItems = (): ContextMenuItem[] => {
    const target = ctxMenu?.node ?? null;
    if (!target) {
      return [
        {
          id: 'add-root-layer',
          label: 'Agregar nueva capa en la raíz',
          description: 'Inserta un bloque visual en el nivel principal',
          icon: <Plus className="w-4 h-4 text-indigo-400" />,
          children: buildAddSubmenu(null),
        },
      ];
    }

    const canHaveChildren = !['input', 'img', 'br', 'hr'].includes(target.tag);
    const hasAnim = animatedNodeIds.has(target.id);

    return [
      {
        id: 'add-child-layer',
        label: canHaveChildren ? 'Agregar capa dentro' : 'Agregar capa en la raíz',
        description: canHaveChildren
          ? `Insertar un bloque hijo dentro de <${target.tag}>`
          : 'Este elemento no admite hijos; se agregará en la raíz',
        icon: <Plus className="w-4 h-4 text-indigo-400" />,
        children: buildAddSubmenu(canHaveChildren ? target.id : null),
      },
      {
        id: 'duplicate-layer',
        label: 'Duplicar capa',
        description: 'Crea una copia exacta con nuevo ID',
        icon: <CopyPlus className="w-4 h-4 text-cyan-400" />,
        onClick: () => onDuplicateNode(target.id),
      },
      {
        id: 'animate-layer',
        label: hasAnim ? 'Ya tiene pista en Timeline' : 'Animar capa en Timeline',
        description: hasAnim
          ? 'Pista de animación activa en la línea de tiempo'
          : 'Crea una pista de animación para esta capa',
        icon: <Sparkles className="w-4 h-4 text-amber-400" />,
        separatorBefore: true,
        onClick: () => onAddTrackForNode(target),
      },
      {
        id: 'keyframe-layer',
        label: `Fijar Keyframe en t=${currentTime.toFixed(2)}s`,
        description: 'Guarda un nodo de animación en el segundo actual',
        icon: <Diamond className="w-4 h-4 text-amber-300" />,
        onClick: () => onFixKeyframeForNode(target),
      },
      {
        id: 'move-up',
        label: 'Subir capa en el orden',
        icon: <ArrowUp className="w-4 h-4 text-slate-400" />,
        separatorBefore: true,
        onClick: () => onMoveNodeOffset(target.id, -1),
      },
      {
        id: 'move-down',
        label: 'Bajar capa en el orden',
        icon: <ArrowDown className="w-4 h-4 text-slate-400" />,
        onClick: () => onMoveNodeOffset(target.id, 1),
      },
      {
        id: 'delete-layer',
        label: 'Borrar capa...',
        description: 'Solicita confirmación antes de eliminar',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        separatorBefore: true,
        onClick: () => requestDeleteWithConfirm(target),
      },
    ];
  };

  const renderTree = (list: CanvasNode[], depth = 0) =>
    list.map((node) => {
      const isSelected = node.id === selectedNodeId;
      const hasAnim = animatedNodeIds.has(node.id);
      return (
        <div key={node.id}>
          <div
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              e.dataTransfer.setData('text/plain', node.id); // Firefox no inicia el arrastre sin datos
              setDraggedId(node.id);
            }}
            onDragOver={(e) => {
              const target = rowDrop(e, node.id);
              if (!target) return setDropHint(null);
              e.preventDefault();
              setDropHint({
                rect: e.currentTarget.getBoundingClientRect(),
                position: target.position,
                horizontal: false,
                label: describeDrop(nodes, target),
              });
            }}
            onDragLeave={() => setDropHint(null)}
            onDragEnd={endDrag}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const target = rowDrop(e, node.id);
              if (draggedId && target) onMoveNode(draggedId, target);
              endDrag();
            }}
            onClick={() => onSelectNode(node.id)}
            onContextMenu={(e) => openContextForNode(e, node)}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group flex items-center justify-between pr-2 py-1.5 text-xs cursor-pointer rounded-md mx-1 my-0.5 transition ${
              isSelected
                ? 'bg-indigo-600/25 text-white border border-indigo-500/40'
                : 'text-slate-300 hover:bg-studio-elevated border border-transparent'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <GripVertical className="w-3 h-3 text-slate-600 group-hover:text-slate-400 shrink-0 cursor-grab" />
              <span className="text-[10px] font-mono px-1 rounded bg-slate-800 text-indigo-300 shrink-0">
                {node.directive ? '@' : node.tag}
              </span>
              <span className="truncate">{node.directive || node.text || node.id}</span>
            </div>

            <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100 shrink-0">
              {hasAnim && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-amber-400"
                  title="Capa animada en timeline"
                />
              )}
              <button
                type="button"
                onClick={(e) => openContextForNode(e, node)}
                className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white"
                title="Abrir menú de opciones de capa (también clic derecho)"
              >
                <MoreVertical className="w-3 h-3" />
              </button>
            </div>
          </div>
          {node.children.length > 0 && renderTree(node.children, depth + 1)}
        </div>
      );
    });

  return (
    <aside className="w-full h-full bg-studio-panel border-r border-studio-border flex flex-col select-none">
      <div className="grid grid-cols-3 border-b border-studio-border text-[11px] font-medium">
        <button
          onClick={() => setTab('layers')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
            tab === 'layers'
              ? 'border-indigo-500 text-white bg-studio-elevated/40'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Capas
        </button>
        <button
          onClick={() => setTab('add')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
            tab === 'add'
              ? 'border-indigo-500 text-white bg-studio-elevated/40'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          Agregar
        </button>
        <button
          onClick={() => setTab('files')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
            tab === 'files'
              ? 'border-indigo-500 text-white bg-studio-elevated/40'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileCode className="w-3.5 h-3.5" />
          Archivos
        </button>
      </div>

      <div
        className="flex-1 overflow-y-auto p-1.5"
        onContextMenu={(e) => {
          if (tab === 'layers') {
            openContextForNode(e, null);
          }
        }}
      >
        {tab === 'layers' && (
          <div className="min-h-full flex flex-col">
            <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>Capas (Clic derecho = menú)</span>
              <span>{nodes.length} raíz</span>
            </div>
            {nodes.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                Sin elementos. Da clic derecho aquí para agregar una capa o usa "Agregar".
              </div>
            ) : (
              renderTree(nodes)
            )}
          </div>
        )}

        {tab === 'add' && (
          <div className="p-1 space-y-2">
            <p className="text-[11px] text-slate-400 px-1">
              Haz clic o <strong>arrastra</strong> cualquier bloque directamente al lienzo.
            </p>
            <div className="p-2 rounded-lg border border-studio-border bg-studio-bg space-y-1.5">
              <div className="text-[11px] font-medium text-slate-300">Iconos animables</div>
              <div className="grid grid-cols-4 gap-1">
                {ICONS.map((icon) => (
                  <button
                    key={icon.id}
                    title={icon.label}
                    aria-label={`Agregar icono ${icon.label}`}
                    onClick={() => onAddIcon(iconNode(icon.id))}
                    className="h-9 flex items-center justify-center rounded bg-studio-panel hover:bg-studio-elevated text-indigo-300"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      {icon.paths.map((d) => <path key={d} d={d} />)}
                    </svg>
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={svgText}
                onChange={(e) => setSvgText(e.target.value)}
                placeholder="O pega aquí tu <svg>…</svg>"
                className="w-full bg-studio-panel border border-studio-border rounded px-1.5 py-1 font-mono text-[10px] text-slate-200"
              />
              {svgText.trim() && (
                <button
                  className="w-full py-1 text-[11px] rounded border border-studio-border text-slate-300 hover:text-white"
                  onClick={() => {
                    const icon = svgFromText(svgText);
                    if (!icon) return window.alert('Ese texto no contiene un <svg> válido.');
                    onAddIcon(icon);
                    setSvgText('');
                  }}
                >
                  Agregar mi SVG
                </button>
              )}
            </div>
            {PALETTE_ITEMS.map((item) => (
              <button
                key={item.type}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-mf-palette', item.type);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onAddPaletteItem(item.type)}
                className="w-full p-2 rounded-lg bg-studio-elevated hover:bg-slate-700/80 border border-studio-border flex items-center gap-2.5 text-left transition cursor-grab active:cursor-grabbing"
              >
                <div className="w-8 h-8 rounded-md bg-studio-bg flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">{item.label}</div>
                  <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'files' && (
          <div className="p-1.5 space-y-2">
            {!project ? (
              <div className="p-3 rounded-lg bg-studio-bg border border-studio-border text-center space-y-2.5">
                <FolderOpen className="w-6 h-6 text-indigo-400 mx-auto" />
                <p className="text-xs text-slate-300">No hay un proyecto local abierto.</p>
                <p className="text-[11px] text-slate-500">
                  Puedes seguir trabajando en modo Vista Independiente o abrir una carpeta local.
                </p>
                <button
                  onClick={onOpenProjectModal}
                  className="w-full py-1.5 text-xs font-medium rounded-md bg-indigo-600 hover:bg-indigo-500 text-white transition"
                >
                  Abrir Proyecto Local
                </button>
              </div>
            ) : (
              <div>
                <NewFileForm angular={project.detectedFramework === 'angular'} onCreate={onCreateFile} />
                <div className="px-1.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">
                  {project.projectName} ({project.files.length} vistas)
                </div>
                <div className="space-y-0.5 mt-1">
                  {[...project.files].sort().map((relPath, i, all) => {
                    const isActive = activeFilePath?.endsWith(relPath);
                    const dir = relPath.slice(0, relPath.lastIndexOf('/') + 1);
                    const newDir = i === 0 || dir !== all[i - 1].slice(0, all[i - 1].lastIndexOf('/') + 1);
                    return (
                      <React.Fragment key={relPath}>
                      {newDir && <div className="px-2 pt-2 text-[10px] text-slate-500 break-all">{dir || './'}</div>}
                      <button
                        onClick={() => onOpenProjectFile(relPath)}
                        className={`w-full text-left px-2 py-1.5 rounded text-xs font-mono truncate transition ${
                          isActive
                            ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-500/40'
                            : 'text-slate-300 hover:bg-studio-elevated'
                        }`}
                        title={relPath}
                      >
                        {relPath.slice(dir.length)}
                      </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          title={
            ctxMenu.node
              ? `Capa <${ctxMenu.node.tag}> #${ctxMenu.node.id}`
              : 'Árbol de Capas'
          }
          items={buildMenuItems()}
          onClose={() => setCtxMenu(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteNode)}
        title="Confirmar eliminación de capa"
        message={
          pendingDeleteNode
            ? `¿Estás seguro de que deseas eliminar permanentemente esta capa del borrador${
                pendingDeleteNode.children.length > 0
                  ? ` junto con sus ${pendingDeleteNode.children.length} subcapa(s)`
                  : ''
              }?`
            : ''
        }
        details={
          pendingDeleteNode
            ? `<${pendingDeleteNode.tag}> id="${pendingDeleteNode.id}"${
                animatedNodeIds.has(pendingDeleteNode.id)
                  ? ' (también se eliminará su pista de animación)'
                  : ''
              }`
            : undefined
        }
        confirmLabel="Sí, borrar capa"
        cancelLabel="Cancelar"
        onConfirm={() => {
          if (pendingDeleteNode) {
            onDeleteNode(pendingDeleteNode.id);
          }
          setPendingDeleteNode(null);
        }}
        onCancel={() => setPendingDeleteNode(null)}
      />
      <DropIndicator hint={dropHint} />
    </aside>
  );
};
