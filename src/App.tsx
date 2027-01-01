import { Panel } from './components/Panel';
import { SVG_TAGS, presetKeyframes } from './engine/icons';
import { readAnimations, writeAnimations } from './engine/animApply';
import { addModelToProject } from './services/addModel';
import { publishModels } from './services/publish3d';
import { modelPaths } from './exporters/model3dBlock';
import { modelPath } from './services/models';
import { Rig3DContext } from './components/Rig3DContext';
import { evaluateRigTrackAtTime, DEFAULT_RIG_VALUES } from './engine/rig';
import { motionPair } from './engine/pair';
import { angularComponent, writeProjectFiles } from './services/projectFiles';
import type { NewFileKind } from './components/NewFileForm';
import { saveAs } from './services/saveAs';
import { animKey, loadAnim, buildFile, persistWorkspace, type WorkspaceState } from './services/workspace';
import { readScrollEffects, writeScrollEffects, type ScrollEffect } from './engine/scrollApply';
import { ScrollContext } from './components/ScrollContext';
import { moveNode, type DropTarget } from './engine/moveNode';
import { allowFramework } from './services/frameworkGuard';
import { pickInitialFile } from './services/pickView';
import { registerModel } from './services/models';
import { CreateProjectModal } from './components/CreateProjectModal';
import { AnimationCodePanel } from './components/AnimationCodePanel';
import { LayoutContext } from './components/LayoutFrame';
import { matches, isTyping } from './services/shortcuts';
import { CAN_SAVE } from './services/env';
import { RealPreview } from './components/RealPreview';
import { ErrorBoundary } from './components/ErrorBoundary';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { StartScreen, rememberProject } from './components/StartScreen';
import type {
  AnimationTrack,
  CanvasDragMode,
  CanvasNode,
  CanvasThemeMode,
  CubicBezier,
  EasingName,
  ExportEngineId,
  FrameworkId,
  ImportedModel3D,
  KeyframeValues,
  ProjectInfo,
  RigKeyframeValues,
  RigTrack,
  StudioStageMode,
  UiLibraryId,
} from './types/studio';
import { FRAMEWORK_ADAPTERS } from './adapters/frameworks';
import {
  appendChildNode,
  deleteNodeById,
  duplicateNodeById,
  findNodeById,
  moveSiblingOffset,
  parseCodeToNodes,
  reorderSiblingNodes,
  serializeNodesToCode,
  updateNodeById,
  type ParsedDocument,
} from './engine/domParser';
import { DEFAULT_KEYFRAME_VALUES, evaluateTrackAtTime } from './engine/animator';
import { createDefaultTracks, createPaletteNode, type PaletteItemType } from './engine/presets';
import { formatLayoutTransform, parseLayoutTransform } from './engine/transformUtils';
import { generateAnimationExport } from './exporters/animationExporters';
import {
  detectLocalProject,
  isBrowserProjectPath,
  readLocalFile,
  reconnectBrowserProject,
  subscribeDesktopMenu,
  writeLocalFile,
} from './services/localFs';

import { TopBar, type WorkspaceLayout } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { VisualCanvas } from './components/VisualCanvas';
import { CodeEditorPanel } from './components/CodeEditorPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { ExportModal } from './components/ExportModal';
import { ProjectDetectModal } from './components/ProjectDetectModal';
import { McpInfoModal } from './components/McpInfoModal';
import { Viewport3D } from './components/Viewport3D';

function findParentNode(nodes: CanvasNode[], id: string): CanvasNode | null {
  for (const node of nodes) {
    if (node.children.some((child) => child.id === id)) return node;
    const found = findParentNode(node.children, id);
    if (found) return found;
  }
  return null;
}

interface AppProps {
  tabId: string;
  initial: Partial<WorkspaceState>;
  onState: (tabId: string, state: WorkspaceState) => void;
  onOpenTab: (state: Partial<WorkspaceState>) => void;
}

const CodeFrame = ({ split, children }: { split: boolean; children: React.ReactNode }) =>
  split ? (
    <Panel id="code" title="Código" side="right" size={Math.max(420, Math.round(window.innerWidth * 0.28))} min={290} max={1100}>
      {children}
    </Panel>
  ) : (
    <div className="flex-1 min-w-[290px] min-h-0 flex flex-col">{children}</div>
  );

export default function App({ tabId, initial, onState, onOpenTab }: AppProps) {
  const [init] = useState(initial);
  const [framework, setFramework] = useState<FrameworkId>(init.framework ?? 'react');
  const [uiLib, setUiLib] = useState<UiLibraryId>(init.uiLib ?? 'tailwind');
  const [layout, setLayout] = useState<WorkspaceLayout>(init.layout ?? 'split');
  const [stageMode, setStageMode] = useState<StudioStageMode>(init.stageMode ?? '2d');
  const [dragMode, setDragMode] = useState<CanvasDragMode>(init.dragMode ?? 'layout');
  const [canvasTheme, setCanvasTheme] = useState<CanvasThemeMode>(init.canvasTheme ?? 'light');

  const [project, setProject] = useState<ProjectInfo | null>(init.project ?? null);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(init.activeFilePath ?? null);
  const [projectNotice, setProjectNotice] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  const initialCode = useMemo(
    () => init.draftCode ?? FRAMEWORK_ADAPTERS[init.framework ?? 'react'].createStarterTemplate(init.uiLib ?? 'tailwind'),
    []
  );
  const [savedCode, setSavedCode] = useState<string>(init.savedCode ?? initialCode);
  const [draftCode, setDraftCode] = useState<string>(initialCode);
  const [parsedDoc, setParsedDoc] = useState<ParsedDocument>(() =>
    init.parsedDoc ?? parseCodeToNodes(initialCode, init.framework ?? 'react')
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    init.selectedNodeId !== undefined ? init.selectedNodeId : 'node-hero-card'
  );
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [tracks, setTracks] = useState<AnimationTrack[]>(() => init.tracks ?? createDefaultTracks());
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(init.currentTime ?? 0);
  const [duration, setDuration] = useState<number>(init.duration ?? 3);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(init.loop ?? true);

  // 3D Rig & Model state
  const [model3D, setModel3D] = useState<ImportedModel3D | null>(init.model3D ?? null);
  const [rigTracks, setRigTracks] = useState<RigTrack[]>(init.rigTracks ?? []);

  const [exportOpen, setExportOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [mcpConnected, setMcpConnected] = useState(false);

  const [savedAnim, setSavedAnim] = useState(() => init.savedAnim ?? animKey({ tracks, duration, loop, rigTracks }));
  const [draftId] = useState(() => init.draftId ?? `draft-${tabId}`);
  const markAnim = (tr: AnimationTrack[]) => setSavedAnim(animKey({ tracks: tr, duration, loop, rigTracks }));

  const isDirty = draftCode !== savedCode || savedAnim !== animKey({ tracks, duration, loop, rigTracks });

  const lastFrameRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (ts: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = ts;
      }
      const delta = (ts - lastFrameRef.current) / 1000;
      lastFrameRef.current = ts;

      setCurrentTime((prev) => {
        const next = prev + delta;
        if (next >= duration) {
          if (loop) return next % duration;
          setIsPlaying(false);
          return duration;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, duration, loop]);

  const snapshot = (): WorkspaceState => ({
    framework, uiLib, layout, stageMode, dragMode, canvasTheme, project, activeFilePath, savedCode, draftCode,
    parsedDoc, selectedNodeId, tracks, rigTracks, duration, loop, currentTime, savedAnim, showStart, draftId, model3D,
  });

  const handleSaveAs = async () => {
    const ext = ({ react: 'tsx', vue: 'vue', blade: 'blade.php', astro: 'astro' } as Record<string, string>)[framework] ?? 'html';
    const out = buildFile(snapshot(), `Vista.${ext}`);
    try {
      const res = await saveAs(out.code, `Vista.${ext}`);
      if (!res) return;
      if (res.path) setActiveFilePath(res.path);
      setDraftCode(out.code);
      setSavedCode(out.code);
      setParsedDoc({ ...parseCodeToNodes(out.code, framework), nodes: parsedDoc.nodes });
      markAnim(tracks);
      const notice = framework === 'react' ? await publishModels(null, modelPaths(parsedDoc.nodes), out.typed) : null;
      if (notice) alert(notice);
      if (out.failed) alert('El archivo se guardó sin las animaciones: no pude marcar un elemento.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al guardar archivo.');
    }
  };

  const handleSave = async () => {
    if (showStart || (activeFilePath && !CAN_SAVE)) return;
    try {
      const res = await persistWorkspace(snapshot());
      if (res.downloaded) alert('Este proyecto se subió como copia, así que el archivo se descargó. Para guardar directo, vuelve a importarlo con «Explorar» ejecutando npm run dev.');
      setSaveFeedback(!activeFilePath ? 'Guardado en «Guardados»' : res.downloaded ? 'Archivo descargado' : 'Guardado en disco');
      const written = res.code ?? draftCode;
      if (written !== draftCode) {
        setDraftCode(written);
        setParsedDoc({ ...parseCodeToNodes(written, framework), nodes: parsedDoc.nodes });
      }
      if (res.notice) alert(res.notice);
      if (res.failed) alert('El código se guardó, pero no pude marcar un elemento: las animaciones quedaron solo en este navegador.');
      setSavedCode(written);
      markAnim(tracks);
      setTimeout(() => setSaveFeedback(null), 2200);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al guardar archivo.');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matches(e, 'save')) {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const saveRef = useRef(handleSave);
  saveRef.current = handleSave;
  useEffect(() => {
    return subscribeDesktopMenu({
      onOpenProject: () => setProjectModalOpen(true),
      onSaveFile: () => saveRef.current(),
    });
  }, []);

  const [showStart, setShowStart] = useState(init.showStart ?? true);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const home = () => onOpenTab({ showStart: true });
    window.addEventListener('mf-home', home);
    return () => window.removeEventListener('mf-home', home);
  }, [onOpenTab]);

  useEffect(() => {
    onState(tabId, snapshot());
  }, [framework, uiLib, layout, stageMode, dragMode, canvasTheme, project, activeFilePath, savedCode, draftCode,
    parsedDoc, selectedNodeId, tracks, rigTracks, duration, loop, currentTime, savedAnim, showStart, model3D]);

  useEffect(() => {
    if (init.pendingFile) {
      loadFile(init.pendingFile, framework).catch((err: unknown) =>
        setProjectNotice(err instanceof Error ? err.message : 'No se pudo abrir el archivo.'));
    } else if (init.pendingProject && project) {
      handleConfirmProject(project, framework, uiLib);
    }
  }, []);

  useEffect(() => {
    const onDel = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (matches(e, 'addKeyframe') && !isTyping(e)) {
        e.preventDefault();
        addKeyframeAt(currentTime);
        return;
      }
      if (!matches(e, 'delete')) return;
      if (showStart || projectModalOpen || stageMode !== '2d' || !selectedNodeId) return;
      if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      e.preventDefault();
      handleDeleteNode(selectedNodeId);
    };
    window.addEventListener('keydown', onDel);
    return () => window.removeEventListener('keydown', onDel);
  });

  const nodeFor = (id?: string) => (id ? findNodeById(parsedDoc.nodes, id) : selectedNode);

  const addKeyframeAt = (t: number, id?: string) => {
    const rigTarget = id?.startsWith('rig:') ? id.slice(4) : !id && stageMode === '3d' ? '__root__' : null;
    if (rigTarget) {
      const track = rigTracks.find((x) => x.targetName === rigTarget);
      const values = track ? evaluateRigTrackAtTime(track, t) : { ...DEFAULT_RIG_VALUES };
      handleUpsertRigKeyframe(rigTarget, rigTarget !== '__root__', values, 'ease-out', t);
      return;
    }
    const node = (!id && motionPair(parsedDoc.nodes, selectedNodeId)?.container) || nodeFor(id);
    if (!node) return;
    const tr = tracks.find((x) => x.nodeId === node.id);
    handleUpsertKeyframe(node, tr ? evaluateTrackAtTime(tr, t) : { ...DEFAULT_KEYFRAME_VALUES }, 'ease-out', t);
  };

  const extendTo = (t: number, id?: string) => {
    const target = id ?? selectedNodeId;
    setTracks((prev) =>
      prev.map((tr) => {
        if (tr.nodeId !== target || !tr.keyframes.length) return tr;
        const sorted = [...tr.keyframes].sort((a, b) => a.time - b.time);
        const last = sorted[sorted.length - 1];
        const isExt = last.id.endsWith('-end') && sorted.length > 1;
        const floor = isExt ? sorted[sorted.length - 2].time : last.time;
        if (t <= floor) return tr;
        const end = { ...last, id: isExt ? last.id : `kf-${Date.now()}-end`, time: t };
        return { ...tr, keyframes: [...(isExt ? sorted.slice(0, -1) : sorted), end] };
      })
    );
  };

  const addModelLayer = (name: string, url: string, format: string) => {
    const id = `mf-model-${Date.now()}`;
    const layer: CanvasNode = {
      id, tag: 'div', name: `Modelo 3D: ${name}`, classes: '', text: '', children: [],
      attrs: { 'data-model3d': registerModel(name, url), 'data-format': format },
      inlineStyle: { width: '240px', height: '240px' },
    };
    // Dentro del único elemento raíz: dos raíces romperían un componente de React.
    const [root] = parsedDoc.nodes;
    const nest = parsedDoc.nodes.length === 1 && !['img', 'input', 'br', 'hr'].includes(root.tag);
    commitVisualNodesToDraft(
      nest ? [{ ...root, children: [...root.children, layer] }] : [...parsedDoc.nodes, layer]
    );
    setSelectedNodeId(id);
  };

  const importModel = (file: File) =>
    addModelLayer(file.name, URL.createObjectURL(file), file.name.split('.').pop()!.toLowerCase());

  const commitVisualNodesToDraft = (nextNodes: CanvasNode[]) => {
    const nextDoc: ParsedDocument = { ...parsedDoc, nodes: nextNodes };
    setParsedDoc(nextDoc);
    const nextCode = serializeNodesToCode(nextNodes, framework, nextDoc);
    setDraftCode(nextCode);
  };

  const scrollEffects = readScrollEffects(draftCode);
  const saveScrollEffects = (effects: ScrollEffect[]) => {
    const next = writeScrollEffects(draftCode, effects, /\.tsx$/.test(activeFilePath ?? '.tsx'));
    if (next === null) return false;
    handleCodeChange(next);
    return true;
  };
  const applyScrollEffect = (effect: ScrollEffect) =>
    saveScrollEffects([...scrollEffects.filter((e) => e.nodeId !== effect.nodeId), effect]);

  // Cambiar la velocidad comprime o estira los tiempos de esa pista.
  const handleTrackSpeed = (nodeId: string, factor: number) => {
    const track = tracks.find((t) => t.nodeId === nodeId);
    if (!track) return;
    const scaled = (time: number) => Number((time / factor).toFixed(2));
    const next = { ...track, delay: scaled(track.delay || 0), keyframes: track.keyframes.map((k) => ({ ...k, time: scaled(k.time) })) };
    const end = next.delay + Math.max(0, ...next.keyframes.map((k) => k.time));
    if (end > duration) setDuration(Number(end.toFixed(2)));
    setTracks((prev) => prev.map((t) => (t.nodeId === nodeId ? next : t)));
  };

  const handleCodeChange = (nextCode: string) => {
    setDraftCode(nextCode);
    const reparsed = parseCodeToNodes(nextCode, framework);
    setParsedDoc(reparsed);
  };

  const handleDiscard = () => {
    const [tr, dur, lp, rig] = JSON.parse(savedAnim);
    setTracks(tr);
    setDuration(dur);
    setLoop(lp);
    setRigTracks(rig);
    setDraftCode(savedCode);
    setParsedDoc(parseCodeToNodes(savedCode, framework));
  };

  // Loads the framework starter as an unsaved draft. project stays as the caller set it.
  const applyTemplate = (fw: FrameworkId, lib: UiLibraryId) => {
    const tpl = FRAMEWORK_ADAPTERS[fw].createStarterTemplate(lib);
    setActiveFilePath(null);
    setFramework(fw);
    setUiLib(lib);
    setSavedCode(tpl);
    setDraftCode(tpl);
    const parsed = parseCodeToNodes(tpl, fw);
    setParsedDoc(parsed);
    setSelectedNodeId(parsed.nodes[0]?.id ?? null);
    const fresh = createDefaultTracks();
    setTracks(fresh);
    markAnim(fresh);
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const loadStandaloneTemplate = (fw: FrameworkId, lib: UiLibraryId) =>
    onOpenTab({ showStart: false, framework: fw, uiLib: lib });

  const handleChangeFramework = (nextFw: FrameworkId) => {
    if (activeFilePath && !allowFramework(framework, nextFw)) return;
    setFramework(nextFw);
    if (!activeFilePath) {
      const tpl = FRAMEWORK_ADAPTERS[nextFw].createStarterTemplate(uiLib);
      setDraftCode(tpl);
      setSavedCode(tpl);
      setParsedDoc(parseCodeToNodes(tpl, nextFw));
    } else {
      setParsedDoc(parseCodeToNodes(draftCode, nextFw));
    }
  };

  const handleChangeUiLib = (nextLib: UiLibraryId) => {
    setUiLib(nextLib);
    if (!activeFilePath) {
      const tpl = FRAMEWORK_ADAPTERS[framework].createStarterTemplate(nextLib);
      setDraftCode(tpl);
      setSavedCode(tpl);
      setParsedDoc(parseCodeToNodes(tpl, framework));
    }
  };

  const frameworkForFile = (relativePath: string, fallback: FrameworkId): FrameworkId =>
    fallback;

  const fullPathOf = (info: ProjectInfo, relativePath: string) => {
    const sep = info.rootPath.includes('\\') ? '\\' : '/';
    return `${info.rootPath}${sep}${relativePath.replace(/\//g, sep)}`;
  };

  const loadFile = async (fullPath: string, currentFw: FrameworkId) => {
    const { content } = await readLocalFile(fullPath);
    const parsed = parseCodeToNodes(content, currentFw);
    const anim = readAnimations(content) ?? loadAnim(fullPath, parsed.nodes);
    setActiveFilePath(fullPath);
    setSavedCode(content);
    setDraftCode(content);
    setFramework(currentFw);
    setParsedDoc(parsed);
    setSelectedNodeId(parsed.nodes[0]?.id ?? null);
    const next = { tracks: anim?.tracks ?? [], duration: anim?.duration ?? duration, loop: anim?.loop ?? loop, rigTracks: anim?.rigTracks ?? [] };
    setTracks(next.tracks);
    setDuration(next.duration);
    setLoop(next.loop);
    setRigTracks(next.rigTracks);
    setSavedAnim(animKey(next));
    setCurrentTime(0);
    setProjectNotice(null);
  };

  // Prefer a real view over a layout partial so opening a project shows a page.
  const loadProjectFile = (info: ProjectInfo, relativePath: string, currentFw: FrameworkId) =>
    loadFile(fullPathOf(info, relativePath), frameworkForFile(relativePath, currentFw));

  const handleConfirmProject = async (info: ProjectInfo, fw: FrameworkId, lib: UiLibraryId) => {
    if (!showStart && isDirty) {
      onOpenTab({ showStart: false, project: info, framework: fw, uiLib: lib, pendingProject: true });
      return;
    }
    setProject(info);
    rememberProject(info);
    setShowStart(false);
    setFramework(fw);
    setUiLib(lib);
    setActiveFilePath(null);
    setProjectNotice(null);

    // The editor used to keep the previous project's starter code, so a new project
    // showed React code. Open the first view instead, and fail visibly if it can't.
    const firstFile = pickInitialFile(info.files, fw);
    if (!firstFile) {
      applyTemplate(fw, lib);
      return;
    }
    await loadProjectFile(info, firstFile, fw).catch((err: unknown) => {
      applyTemplate(fw, lib);
      setProjectNotice(
        err instanceof Error ? err.message : 'No se pudo leer el primer archivo del proyecto.'
      );
    });
  };

  const handleCreateFile = async (kind: NewFileKind, name: string) => {
    if (!project) return;
    const files = kind === 'angular' ? angularComponent(name) : { [name]: '' };
    await writeProjectFiles(project, files);
    const views = Object.keys(files).filter((f) => /\.(tsx|jsx|vue|astro|html)$/.test(f));
    const next = { ...project, files: [...new Set([...project.files, ...views])] };
    setProject(next);
    alert(`Creado: ${Object.keys(files).join(', ')}`);
    if (views[0]) {
      onOpenTab({ showStart: false, project: next, framework: kind === 'angular' ? 'angular' : framework, uiLib, pendingFile: fullPathOf(next, views[0]) });
    }
  };

  const handleAddModelToProject = async () => {
    try {
      if (!project || !model3D) throw new Error('Abre tu proyecto e importa tu modelo primero.');
      alert(await addModelToProject(project, framework, model3D, { tracks, rigTracks, duration, loop }));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo agregar el modelo.');
    }
  };

  const handleOpenProjectFile = async (relativePath: string) => {
    if (!project) return;
    const pendingFile = fullPathOf(project, relativePath);
    if (pendingFile === activeFilePath) return;
    onOpenTab({ showStart: false, project, framework, uiLib, pendingFile });
  };

  const handleReconnectProject = async () => {
    if (!project) return;
    setReconnecting(true);
    try {
      const result = await reconnectBrowserProject(project.rootPath);
      if (result === 'cancelled') return;
      if (result === 'mismatch') {
        setProjectNotice('Elegiste otra carpeta. Selecciona la misma que abriste antes.');
        return;
      }
      if (result === 'unsupported') {
        setProjectNotice(
          'Este navegador no puede recordar carpetas (Firefox). Usa Chrome/Edge o vuelve a abrir el proyecto desde «Abrir proyecto».'
        );
        return;
      }
      const firstFile = pickInitialFile(project.files, framework);
      if (firstFile) await loadProjectFile(project, firstFile, framework);
      else {
        applyTemplate(framework, uiLib);
        setProjectNotice(null);
      }
    } catch (err) {
      setProjectNotice(err instanceof Error ? err.message : 'No se pudo reconectar la carpeta.');
    } finally {
      setReconnecting(false);
    }
  };

  const handleUpdateNode = (nodeId: string, updater: (n: CanvasNode) => CanvasNode) => {
    const nextNodes = updateNodeById(parsedDoc.nodes, nodeId, updater);
    commitVisualNodesToDraft(nextNodes);
  };

  const handleDeleteNode = (nodeId: string) => {
    const nextNodes = deleteNodeById(parsedDoc.nodes, nodeId);
    commitVisualNodesToDraft(nextNodes);
    setTracks((prev) => prev.filter((t) => t.nodeId !== nodeId));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  const handleDuplicateNode = (nodeId: string) => {
    if (findNodeById(parsedDoc.nodes, nodeId)?.directive) return;
    const { nodes: nextNodes, clonedId } = duplicateNodeById(parsedDoc.nodes, nodeId);
    commitVisualNodesToDraft(nextNodes);
    if (clonedId) setSelectedNodeId(clonedId);
  };

  const handleMoveNode = (dragId: string, target: DropTarget) => {
    const moved = moveNode(parsedDoc.nodes, dragId, target);
    if (moved === parsedDoc.nodes) return;
    // El desplazamiento libre era relativo a la posición anterior: solo se conserva la rotación.
    const nextNodes = updateNodeById(moved, dragId, (n) => {
      const { transform, ...inlineStyle } = n.inlineStyle;
      const { rotate } = parseLayoutTransform(transform);
      const kept = formatLayoutTransform({ x: 0, y: 0, rotate });
      return { ...n, inlineStyle: kept ? { ...inlineStyle, transform: kept } : inlineStyle };
    });
    commitVisualNodesToDraft(nextNodes);
    setSelectedNodeId(dragId);
  };

  const handleMoveNodeOffset = (nodeId: string, offset: -1 | 1) => {
    const nextNodes = moveSiblingOffset(parsedDoc.nodes, nodeId, offset);
    commitVisualNodesToDraft(nextNodes);
  };

  const handleAddPaletteItem = (type: PaletteItemType, explicitParentId?: string | null) => {
    const newNode = createPaletteNode(type, uiLib);
    let parentId = explicitParentId !== undefined ? explicitParentId : selectedNodeId;
    // Never nest elements inside a directive node.
    const parentNode = parentId ? findNodeById(parsedDoc.nodes, parentId) : null;
    if (parentNode?.directive) {
      parentId = findParentNode(parsedDoc.nodes, parentNode.id)?.id ?? null;
    }
    const nextNodes = appendChildNode(parsedDoc.nodes, parentId, newNode);
    commitVisualNodesToDraft(nextNodes);
    setSelectedNodeId(newNode.id);
    return newNode;
  };

  const handleReorderNodes = (dragId: string, targetId: string) => {
    const nextNodes = reorderSiblingNodes(parsedDoc.nodes, dragId, targetId);
    commitVisualNodesToDraft(nextNodes);
  };

  // Contenedor y 3D van siempre juntos: al animar uno se crea el keyframe que falte en el otro.
  const seedRig = (times: number[]) => {
    setRigTracks((prev) => {
      const old = prev.find((t) => t.targetName === '__root__');
      const missing = times.filter((time) => !old?.keyframes.some((k) => Math.abs(k.time - time) < 0.06));
      if (!missing.length) return prev;
      const added = missing.map((time) => ({
        id: `rkf-${Date.now()}-${time}`,
        time,
        easing: 'ease-out' as const,
        values: old ? evaluateRigTrackAtTime(old, time) : { ...DEFAULT_RIG_VALUES },
      }));
      const track = {
        targetName: '__root__',
        isBone: false,
        keyframes: [...(old?.keyframes ?? []), ...added].sort((a, b) => a.time - b.time),
      };
      return old ? prev.map((t) => (t === old ? track : t)) : [...prev, track];
    });
  };

  const seed2D = (node: CanvasNode, times: number[]) => {
    setTracks((prev) => {
      const old = prev.find((t) => t.nodeId === node.id);
      const missing = times.filter((time) => !old?.keyframes.some((k) => Math.abs(k.time - time) < 0.06));
      if (!missing.length) return prev;
      const added = missing.map((time) => ({
        id: `kf-${node.id}-${Date.now()}-${time}`,
        time,
        easing: 'ease-out' as const,
        values: old?.keyframes.length ? evaluateTrackAtTime(old, time) : { ...DEFAULT_KEYFRAME_VALUES },
      }));
      const track = {
        nodeId: node.id,
        label: old?.label ?? `<${node.tag}> ${node.text.slice(0, 14) || node.id}`,
        delay: old?.delay ?? 0,
        keyframes: [...(old?.keyframes ?? []), ...added].sort((a, b) => a.time - b.time),
      };
      return old ? prev.map((t) => (t === old ? track : t)) : [...prev, track];
    });
  };

  const seedPairedRig = (node: CanvasNode, times: number[]) => {
    if (motionPair(parsedDoc.nodes, node.id)?.container.id === node.id) seedRig(times);
  };

  const ensureTrackForNode = (target: CanvasNode) => {
    const pair = motionPair(parsedDoc.nodes, target.id);
    const node = pair?.container ?? target;
    if (pair) seedRig([0, Math.min(1, duration)]);
    setTracks((prev) => {
      if (prev.some((t) => t.nodeId === node.id)) return prev;
      return [
        ...prev,
        {
          nodeId: node.id,
          label: `<${node.tag}> ${node.text.slice(0, 14) || node.id}`,
          delay: 0,
          keyframes: [
            {
              id: `kf-${node.id}-0`,
              time: 0,
              easing: 'ease-out',
              values: { ...DEFAULT_KEYFRAME_VALUES },
            },
            {
              id: `kf-${node.id}-1`,
              time: Math.min(1, duration),
              easing: 'spring-pop',
              values: { x: 0, y: -16, scale: 1.05, rotate: 0, opacity: 1 },
            },
          ],
        },
      ];
    });
  };

  const handleUpsertKeyframe = (
    node: CanvasNode,
    values: KeyframeValues,
    easing: EasingName,
    explicitTime?: number,
    bezier?: CubicBezier,
    delay?: number
  ) => {
    const tSnap = Number((explicitTime !== undefined ? explicitTime : currentTime).toFixed(2));
    seedPairedRig(node, [tSnap]);
    setTracks((prev) => {
      const existing = prev.find((tr) => tr.nodeId === node.id);
      if (!existing) {
        const kfId = `kf-${Date.now()}`;
        setSelectedKeyframeId(kfId);
        return [
          ...prev,
          {
            nodeId: node.id,
            label: `<${node.tag}> ${node.text.slice(0, 14) || node.id}`,
            delay: delay ?? 0,
            keyframes: [{ id: kfId, time: tSnap, easing, bezier, values }],
          },
        ];
      }

      return prev.map((tr) => {
        if (tr.nodeId !== node.id) return tr;
        const nextDelay = delay !== undefined ? delay : tr.delay;
        const nearIdx = tr.keyframes.findIndex((k) => Math.abs(k.time - tSnap) < 0.06);
        if (nearIdx !== -1) {
          const updated = [...tr.keyframes];
          updated[nearIdx] = { ...updated[nearIdx], values, easing, bezier };
          setSelectedKeyframeId(updated[nearIdx].id);
          return { ...tr, delay: nextDelay, keyframes: updated };
        }
        const kfId = `kf-${Date.now()}`;
        setSelectedKeyframeId(kfId);
        return {
          ...tr,
          delay: nextDelay,
          keyframes: [...tr.keyframes, { id: kfId, time: tSnap, easing, bezier, values }].sort(
            (a, b) => a.time - b.time
          ),
        };
      });
    });
  };

  // Middle-click / Context menu: expand animation by appending a new end keyframe node
  const handleExpandAnimation = (node: CanvasNode): { endTime: number; duration: number } => {
    const existing = tracks.find((tr) => tr.nodeId === node.id);
    if (!existing || existing.keyframes.length === 0) {
      const endTime = Number(Math.max(1.0, duration).toFixed(2));
      const newDuration = Math.max(duration, endTime);
      const endKfId = `kf-${Date.now()}-end`;
      seedPairedRig(node, [0, endTime]);
      setDuration(newDuration);
      setTracks((prev) => [
        ...prev.filter((t) => t.nodeId !== node.id),
        {
          nodeId: node.id,
          label: `<${node.tag}> ${node.text.slice(0, 14) || node.id}`,
          delay: 0,
          keyframes: [
            {
              id: `kf-${Date.now()}-start`,
              time: 0,
              easing: 'ease-out' as const,
              values: { ...DEFAULT_KEYFRAME_VALUES },
            },
            {
              id: endKfId,
              time: endTime,
              easing: 'spring-pop',
              values: { x: 0, y: -16, scale: 1.04, rotate: 0, opacity: 1 },
            },
          ],
        },
      ]);
      setSelectedKeyframeId(endKfId);
      setCurrentTime(endTime);
      return { endTime, duration: newDuration };
    }

    const sorted = [...existing.keyframes].sort((a, b) => a.time - b.time);
    const lastKf = sorted[sorted.length - 1];
    const endTime = Number((lastKf.time + 1.0).toFixed(2));
    const newDuration = Math.max(duration, endTime);
    const endKfId = `kf-${Date.now()}-end`;

    // Smoothly settle back or extend progression from the last keyframe
    const isAtRest =
      lastKf.values.x === 0 &&
      lastKf.values.y === 0 &&
      lastKf.values.scale === 1 &&
      lastKf.values.rotate === 0;

    const expandedValues: KeyframeValues = {
      ...sorted[0].values,
      ...(isAtRest ? { x: 24, y: -12, scale: 1.05 } : { x: 0, y: 0, scale: 1 }),
      rotate: 0,
      opacity: 1,
    };

    seedPairedRig(node, [endTime]);
    setDuration(newDuration);
    setTracks((prev) =>
      prev.map((tr) =>
        tr.nodeId === node.id
          ? {
              ...tr,
              keyframes: [
                ...tr.keyframes,
                {
                  id: endKfId,
                  time: endTime,
                  easing: 'ease-out' as const,
                  values: expandedValues,
                },
              ].sort((a, b) => a.time - b.time),
            }
          : tr
      )
    );
    setSelectedKeyframeId(endKfId);
    setCurrentTime(endTime);
    return { endTime, duration: newDuration };
  };

  const handleUpsertRigKeyframe = (
    targetName: string,
    isBone: boolean,
    values: RigKeyframeValues,
    easing: EasingName = 'ease-out',
    explicitTime?: number
  ) => {
    const tSnap = Number((explicitTime !== undefined ? explicitTime : currentTime).toFixed(2));
    const pair = stageMode === '2d' ? motionPair(parsedDoc.nodes, selectedNodeId) : null;
    if (pair) seed2D(pair.container, [tSnap]);
    setRigTracks((prev) => {
      const existing = prev.find((t) => t.targetName === targetName);
      if (!existing) {
        return [
          ...prev,
          {
            targetName,
            isBone,
            keyframes: [{ id: `rkf-${Date.now()}`, time: tSnap, easing, values }],
          },
        ];
      }
      return prev.map((t) => {
        if (t.targetName !== targetName) return t;
        const nearIdx = t.keyframes.findIndex((k) => Math.abs(k.time - tSnap) < 0.06);
        if (nearIdx !== -1) {
          const updated = [...t.keyframes];
          updated[nearIdx] = { ...updated[nearIdx], values, easing };
          return { ...t, keyframes: updated };
        }
        return {
          ...t,
          keyframes: [
            ...t.keyframes,
            { id: `rkf-${Date.now()}`, time: tSnap, easing, values },
          ].sort((a, b) => a.time - b.time),
        };
      });
    });
  };

  // Color real del elemento en el lienzo, como punto de partida de la animación.
  const paintOf = (nodeId: string, key: 'color' | 'background') => {
    const docs = [document, ...Array.from(document.querySelectorAll('iframe'), (f) => f.contentDocument)];
    for (const doc of docs) {
      const el = doc?.querySelector(`[data-mf-id="${nodeId}"]`);
      if (el) {
        const style = el.ownerDocument.defaultView!.getComputedStyle(el);
        return key === 'color' ? style.color : style.backgroundColor;
      }
    }
    return key === 'color' ? '#000000' : '#ffffff';
  };

  const handleTrackColor = (node: CanvasNode, key: 'color' | 'background', value: string | null) => {
    const existing = tracks.find((t) => t.nodeId === node.id);
    if (value === null) {
      setTracks((prev) => prev.map((t) => t.nodeId !== node.id ? t
        : { ...t, keyframes: t.keyframes.map((k) => ({ ...k, values: { ...k.values, [key]: undefined } })) }));
      return;
    }
    const animated = existing?.keyframes.some((k) => k.values[key]);
    const base = animated ? undefined : paintOf(node.id, key);
    setTracks((prev) => {
      const track = prev.find((t) => t.nodeId === node.id) ?? {
        nodeId: node.id,
        label: `<${node.tag}> ${node.text.slice(0, 14) || node.id}`,
        delay: 0,
        keyframes: [0, Math.min(1, duration)].map((time, i) => ({
          id: `kf-${Date.now()}-${i}`, time, easing: 'ease-in-out' as const, values: { ...DEFAULT_KEYFRAME_VALUES },
        })),
      };
      const seeded = base
        ? { ...track, keyframes: track.keyframes.map((k) => ({ ...k, values: { ...k.values, [key]: base } })) }
        : track;
      return [...prev.filter((t) => t.nodeId !== node.id), seeded];
    });
    if (!existing) seedPairedRig(node, [0, Math.min(1, duration)]);
    const values = existing ? evaluateTrackAtTime(existing, currentTime) : { ...DEFAULT_KEYFRAME_VALUES };
    handleUpsertKeyframe(node, { ...values, [key]: value }, 'ease-in-out');
  };

  const handleApplyPreset = (node: CanvasNode, presetId: string) => {
    const old = tracks.find((t) => t.nodeId === node.id);
    const track: AnimationTrack = {
      nodeId: node.id,
      label: `<${node.tag}> ${node.text.slice(0, 14) || node.id}`,
      delay: old?.delay ?? 0,
      keyframes: presetKeyframes(presetId, old?.keyframes[0]?.values),
    };
    seedPairedRig(node, track.keyframes.map((k) => k.time));
    setTracks((prev) => [...prev.filter((t) => t.nodeId !== node.id), track]);
    setDuration((d) => Math.max(d, 1 + track.delay));
    setSelectedKeyframeId(null);
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const handleAddIcon = (icon: CanvasNode) => {
    const selected = selectedNodeId ? findNodeById(parsedDoc.nodes, selectedNodeId) : null;
    const closed = !selected || selected.directive || SVG_TAGS.has(selected.tag) || ['img', 'input', 'br', 'hr', 'textarea'].includes(selected.tag);
    const parentId = closed ? parsedDoc.nodes[0]?.id ?? null : selected.id;
    commitVisualNodesToDraft(appendChildNode(parsedDoc.nodes, parentId, icon));
    setSelectedNodeId(icon.id);
  };

  const handleUpdateTrackDelay = (nodeId: string, delay: number) => {
    setTracks((prev) => prev.map((t) => (t.nodeId === nodeId ? { ...t, delay } : t)));
  };

  const handleMoveKeyframe = (nodeId: string, kfId: string, newTime: number) => {
    setTracks((prev) =>
      prev.map((tr) => {
        if (tr.nodeId !== nodeId) return tr;
        return {
          ...tr,
          keyframes: tr.keyframes
            .map((k) => (k.id === kfId ? { ...k, time: newTime } : k))
            .sort((a, b) => a.time - b.time),
        };
      })
    );
    setCurrentTime(newTime);
  };

  // Sin keyframes no queda pista.
  const handleDeleteKeyframe = (nodeId: string, kfId: string) => {
    if (nodeId.startsWith('rig:')) {
      const target = nodeId.slice(4);
      setRigTracks((prev) =>
        prev
          .map((tr) => (tr.targetName === target ? { ...tr, keyframes: tr.keyframes.filter((k) => k.id !== kfId) } : tr))
          .filter((tr) => tr.keyframes.length)
      );
    } else {
      setTracks((prev) =>
        prev
          .map((tr) => (tr.nodeId === nodeId ? { ...tr, keyframes: tr.keyframes.filter((k) => k.id !== kfId) } : tr))
          .filter((tr) => tr.keyframes.length)
      );
    }
    setSelectedKeyframeId(null);
  };

  // Live MCP Bridge Sync
  const liveStateRef = useRef({
    framework,
    uiLib,
    layout,
    dragMode,
    canvasTheme,
    project,
    activeFilePath,
    isDirty,
    draftCode,
    parsedDoc,
    selectedNodeId,
    tracks,
    rigTracks,
    currentTime,
    duration,
    isPlaying,
    loop,
  });
  liveStateRef.current = {
    framework,
    uiLib,
    layout,
    dragMode,
    canvasTheme,
    project,
    activeFilePath,
    isDirty,
    draftCode,
    parsedDoc,
    selectedNodeId,
    tracks,
    rigTracks,
    currentTime,
    duration,
    isPlaying,
    loop,
  };

  useEffect(() => {
    let active = true;

    const executeMcpToolInUi = async (
      tool: string,
      args: Record<string, unknown>
    ): Promise<Record<string, unknown>> => {
      const snap = liveStateRef.current;

      switch (tool) {
        case 'studio_get_state':
          return {
            framework: snap.framework,
            uiLib: snap.uiLib,
            layout: snap.layout,
            dragMode: snap.dragMode,
            canvasTheme: snap.canvasTheme,
            project: snap.project,
            activeFilePath: snap.activeFilePath,
            isDirty: snap.isDirty,
            selectedNodeId: snap.selectedNodeId,
            nodes: snap.parsedDoc.nodes,
            tracks: snap.tracks,
            rigTracks: snap.rigTracks,
            currentTime: snap.currentTime,
            duration: snap.duration,
            isPlaying: snap.isPlaying,
            loop: snap.loop,
            code: snap.draftCode,
          };

        case 'studio_detect_project': {
          const info = await detectLocalProject(String(args.dirPath ?? ''));
          return { ok: true, project: info };
        }

        case 'studio_open_project': {
          const info = await detectLocalProject(String(args.dirPath ?? ''));
          const fw = (args.framework as FrameworkId) || info.detectedFramework;
          const lib = (args.uiLib as UiLibraryId) || info.detectedUiLib;
          handleConfirmProject(info, fw, lib);
          return { ok: true, project: info, framework: fw, uiLib: lib };
        }

        case 'studio_open_file': {
          const rawPath = String(args.filePath ?? '');
          if (snap.project && !rawPath.startsWith('/') && !/^[a-zA-Z]:/.test(rawPath)) {
            await handleOpenProjectFile(rawPath);
            return { ok: true, opened: rawPath };
          }
          onOpenTab({ showStart: false, framework: snap.framework, uiLib: snap.uiLib, pendingFile: rawPath });
          return { ok: true, filePath: rawPath };
        }

        case 'studio_new_standalone_view': {
          const fw = (args.framework as FrameworkId) || snap.framework;
          const lib = (args.uiLib as UiLibraryId) || snap.uiLib;
          loadStandaloneTemplate(fw, lib);
          return { ok: true, framework: fw, uiLib: lib };
        }

        case 'studio_set_framework': {
          const fw = args.framework as FrameworkId;
          handleChangeFramework(fw);
          return { ok: true, framework: fw };
        }

        case 'studio_set_ui_library': {
          const lib = args.uiLib as UiLibraryId;
          handleChangeUiLib(lib);
          return { ok: true, uiLib: lib };
        }

        case 'studio_set_viewport': {
          if (args.layout) setLayout(args.layout as WorkspaceLayout);
          if (args.dragMode) setDragMode(args.dragMode as CanvasDragMode);
          if (args.canvasTheme) setCanvasTheme(args.canvasTheme as CanvasThemeMode);
          return { ok: true };
        }

        case 'studio_add_element': {
          const type = (args.type as PaletteItemType) || 'container';
          const parentId =
            args.parentId !== undefined ? (args.parentId as string | null) : snap.selectedNodeId;
          const created = createPaletteNode(type, snap.uiLib);
          if (args.text !== undefined) created.text = String(args.text);
          if (args.classes !== undefined) created.classes = String(args.classes);
          if (args.inlineStyle && typeof args.inlineStyle === 'object') {
            created.inlineStyle = {
              ...created.inlineStyle,
              ...(args.inlineStyle as Record<string, string>),
            };
          }
          const nextNodes = appendChildNode(snap.parsedDoc.nodes, parentId, created);
          commitVisualNodesToDraft(nextNodes);
          setSelectedNodeId(created.id);
          return { ok: true, node: created };
        }

        case 'studio_update_element': {
          const nodeId = String(args.nodeId ?? '');
          const target = findNodeById(snap.parsedDoc.nodes, nodeId);
          if (!target) throw new Error(`No existe ningún nodo con id "${nodeId}".`);

          handleUpdateNode(nodeId, (n) => {
            let nextClasses = args.classes !== undefined ? String(args.classes) : n.classes;
            if (args.addClasses) {
              const tokens = nextClasses.split(/\s+/).filter(Boolean);
              for (const t of String(args.addClasses).split(/\s+/).filter(Boolean)) {
                if (!tokens.includes(t)) tokens.push(t);
              }
              nextClasses = tokens.join(' ');
            }
            if (args.removeClasses) {
              const toRemove = new Set(String(args.removeClasses).split(/\s+/).filter(Boolean));
              nextClasses = nextClasses
                .split(/\s+/)
                .filter((t) => t && !toRemove.has(t))
                .join(' ');
            }

            const nextStyle = { ...n.inlineStyle };
            if (args.inlineStyle && typeof args.inlineStyle === 'object') {
              Object.assign(nextStyle, args.inlineStyle as Record<string, string>);
            }
            if (args.x !== undefined || args.y !== undefined || args.rotate !== undefined) {
              const cur = parseLayoutTransform(nextStyle.transform);
              const formatted = formatLayoutTransform({
                x: args.x !== undefined ? Number(args.x) : cur.x,
                y: args.y !== undefined ? Number(args.y) : cur.y,
                rotate: args.rotate !== undefined ? Number(args.rotate) : cur.rotate,
              });
              if (formatted) nextStyle.transform = formatted;
              else delete nextStyle.transform;
            }
            if (args.width !== undefined) {
              if (args.width) {
                nextStyle.width = String(args.width);
                nextStyle['max-width'] = 'none';
              } else {
                delete nextStyle.width;
                delete nextStyle['max-width'];
              }
            }
            if (args.height !== undefined) {
              if (args.height) nextStyle.height = String(args.height);
              else delete nextStyle.height;
            }

            return {
              ...n,
              text: args.text !== undefined ? String(args.text) : n.text,
              classes: nextClasses,
              inlineStyle: nextStyle,
              attrs:
                args.attrs && typeof args.attrs === 'object'
                  ? { ...n.attrs, ...(args.attrs as Record<string, string>) }
                  : n.attrs,
            };
          });
          return { ok: true, nodeId };
        }

        case 'studio_reorder_element': {
          handleReorderNodes(String(args.dragId ?? ''), String(args.targetId ?? ''));
          return { ok: true };
        }

        case 'studio_delete_element': {
          const nodeId = String(args.nodeId ?? '');
          handleDeleteNode(nodeId);
          return { ok: true, deleted: nodeId };
        }

        case 'studio_select_element': {
          const nid = args.nodeId ? String(args.nodeId) : null;
          setSelectedNodeId(nid);
          return { ok: true, selectedNodeId: nid };
        }

        case 'studio_set_code': {
          handleCodeChange(String(args.code ?? ''));
          return { ok: true };
        }

        case 'studio_upsert_keyframe': {
          const nodeId = String(args.nodeId ?? snap.selectedNodeId ?? '');
          const node = findNodeById(snap.parsedDoc.nodes, nodeId);
          if (!node) throw new Error(`No existe ningún nodo con id "${nodeId}" para animar.`);
          const time = Number(args.time ?? snap.currentTime);
          const values: KeyframeValues = {
            x: Number(args.x ?? 0),
            y: Number(args.y ?? 0),
            scale: Number(args.scale ?? 1),
            rotate: Number(args.rotate ?? 0),
            opacity: Number(args.opacity ?? 1),
            color: args.color ? String(args.color) : undefined,
            background: args.background ? String(args.background) : undefined,
          };
          const easing = (args.easing as EasingName) || 'ease-out';
          handleUpsertKeyframe(
            node,
            values,
            easing,
            time,
            args.bezier as CubicBezier | undefined,
            args.delay !== undefined ? Number(args.delay) : undefined
          );
          setCurrentTime(time);
          return { ok: true, nodeId, time, values, easing };
        }

        case 'studio_delete_keyframe': {
          const nodeId = String(args.nodeId ?? '');
          if (args.removeTrack) {
            setTracks((prev) => prev.filter((t) => t.nodeId !== nodeId));
          } else if (args.keyframeId) {
            handleDeleteKeyframe(nodeId, String(args.keyframeId));
          }
          return { ok: true };
        }

        case 'studio_control_timeline': {
          if (args.duration !== undefined) setDuration(Math.max(0.5, Number(args.duration)));
          if (args.loop !== undefined) setLoop(Boolean(args.loop));
          if (args.action === 'play') setIsPlaying(true);
          if (args.action === 'pause') setIsPlaying(false);
          if (args.action === 'stop') {
            setIsPlaying(false);
            setCurrentTime(0);
          }
          if (args.time !== undefined) {
            setIsPlaying(false);
            setCurrentTime(Math.max(0, Number(args.time)));
          }
          return { ok: true };
        }

        case 'studio_export_animation': {
          const rawEngine = String(args.engine || 'css-tailwind');
          const engine = (rawEngine === 'threejs' ? 'threejs-ts' : rawEngine) as ExportEngineId;
          const compiled = generateAnimationExport(
            engine,
            snap.tracks,
            snap.duration,
            snap.loop,
            snap.rigTracks,
            model3D
          );
          return { ok: true, engine, code: compiled };
        }

        case 'studio_save_file': {
          await saveRef.current();
          return { ok: true, savedPath: snap.activeFilePath };
        }

        case 'studio_discard_changes': {
          handleDiscard();
          return { ok: true };
        }

        default:
          throw new Error(`Herramienta MCP desconocida: ${tool}`);
      }
    };

    const syncCycle = async () => {
      if (!CAN_SAVE) return;
      try {
        const snap = liveStateRef.current;
        const stateRes = await fetch('/api/mcp/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            framework: snap.framework,
            uiLib: snap.uiLib,
            layout: snap.layout,
            dragMode: snap.dragMode,
            canvasTheme: snap.canvasTheme,
            project: snap.project,
            activeFilePath: snap.activeFilePath,
            isDirty: snap.isDirty,
            selectedNodeId: snap.selectedNodeId,
            nodes: snap.parsedDoc.nodes,
            tracks: snap.tracks,
            rigTracks: snap.rigTracks,
            currentTime: snap.currentTime,
            duration: snap.duration,
            isPlaying: snap.isPlaying,
            loop: snap.loop,
            code: snap.draftCode,
          }),
        });
        if (!active) return;
        setMcpConnected(stateRes.ok);

        const pollRes = await fetch('/api/mcp/poll');
        if (!pollRes.ok || !active) return;
        const { commands } = (await pollRes.json()) as {
          commands: Array<{ id: string; tool: string; args: Record<string, unknown> }>;
        };

        for (const cmd of commands || []) {
          try {
            const result = await executeMcpToolInUi(cmd.tool, cmd.args);
            await fetch('/api/mcp/result', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: cmd.id, ok: true, result }),
            });
          } catch (err) {
            await fetch('/api/mcp/result', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: cmd.id,
                ok: false,
                error: err instanceof Error ? err.message : String(err),
              }),
            });
          }
        }
      } catch {
        if (active) setMcpConnected(false);
      }
    };

    const interval = setInterval(syncCycle, 400);
    syncCycle();

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [model3D]);

  const selectedNode = useMemo(
    () => findNodeById(parsedDoc.nodes, selectedNodeId),
    [parsedDoc.nodes, selectedNodeId]
  );

  const animatedNodeIds = useMemo(() => new Set(tracks.map((t) => t.nodeId)), [tracks]);

  // Combine 2D tracks + 3D Rig tracks for the bottom Timeline view
  const combinedTimelineTracks: AnimationTrack[] = useMemo(() => {
    const convertedRigTracks: AnimationTrack[] = rigTracks.map((rt) => ({
      nodeId: `rig:${rt.targetName}`,
      label: rt.targetName === '__root__' ? '📦 3D Objeto Raíz' : `🦴 Rig: ${rt.targetName}`,
      delay: 0,
      keyframes: rt.keyframes.map((rk) => ({
        id: rk.id,
        time: rk.time,
        easing: rk.easing,
        values: {
          x: rk.values.posX * 100,
          y: rk.values.posY * 100,
          scale: rk.values.scale,
          rotate: rk.values.rotZ,
          opacity: 1,
        },
      })),
    }));
    return [...tracks, ...convertedRigTracks];
  }, [tracks, rigTracks]);

  const pair = stageMode === '2d' ? motionPair(parsedDoc.nodes, selectedNodeId) : null;
  const motionNode = pair?.container ?? selectedNode;
  const motionTrack = tracks.find((t) => t.nodeId === motionNode?.id) ?? null;

  // En una pareja ambas filas existen siempre, aunque aún no tengan keyframes.
  const timelineTracks: AnimationTrack[] = (() => {
    if (stageMode === '3d') return combinedTimelineTracks.filter((t) => t.nodeId.startsWith('rig:'));
    if (!pair) {
      return selectedNode ? combinedTimelineTracks.filter((t) => !t.nodeId.startsWith('rig:')) : combinedTimelineTracks;
    }
    const empty = (nodeId: string, label: string): AnimationTrack => ({ nodeId, label, delay: 0, keyframes: [] });
    const list = [...combinedTimelineTracks];
    if (!list.some((t) => t.nodeId === pair.container.id)) {
      list.push(empty(pair.container.id, `<${pair.container.tag}> ${pair.container.text.slice(0, 14) || pair.container.id}`));
    }
    if (!list.some((t) => t.nodeId === 'rig:__root__')) list.push(empty('rig:__root__', '📦 3D Objeto Raíz'));
    return list;
  })();

  return (
    <div className="h-full w-full flex flex-col bg-studio-bg text-slate-100 overflow-hidden">
      <TopBar
        framework={framework}
        uiLib={uiLib}
        layout={layout}
        stageMode={stageMode}
        project={project}
        activeFilePath={activeFilePath}
        isDirty={isDirty}
        saveFeedback={saveFeedback}
        mcpConnected={mcpConnected}
        onChangeFramework={handleChangeFramework}
        onChangeUiLib={handleChangeUiLib}
        onChangeLayout={setLayout}
        onChangeStageMode={setStageMode}
        onOpenProjectModal={() => setProjectModalOpen(true)}
        onNewStandaloneView={() => loadStandaloneTemplate(framework, uiLib)}
        onSave={handleSave}
        onSaveAs={handleSaveAs}
        onDiscard={handleDiscard}
        onOpenExportModal={() => setExportOpen(true)}
        onOpenMcpModal={() => setMcpModalOpen(true)}
      />

      <div className="flex-1 flex overflow-hidden">
        {stageMode === '2d' ? (
          <>
            <Panel id="left" title="Capas" side="left" size={240} max={480}>
            <LeftSidebar
              onAddIcon={handleAddIcon}
              onCreateFile={handleCreateFile}
              nodes={parsedDoc.nodes}
              selectedNodeId={selectedNodeId}
              animatedNodeIds={animatedNodeIds}
              currentTime={currentTime}
              project={project}
              activeFilePath={activeFilePath}
              onSelectNode={setSelectedNodeId}
              onDeleteNode={handleDeleteNode}
              onDuplicateNode={handleDuplicateNode}
              onMoveNode={handleMoveNode}
              onMoveNodeOffset={handleMoveNodeOffset}
              onAddPaletteItem={(type, parentId) => handleAddPaletteItem(type, parentId)}
              onAddTrackForNode={ensureTrackForNode}
              onFixKeyframeForNode={(node) => {
                const tr = tracks.find((t) => t.nodeId === node.id);
                const vals = tr
                  ? evaluateTrackAtTime(tr, currentTime)
                  : { ...DEFAULT_KEYFRAME_VALUES };
                handleUpsertKeyframe(node, vals, 'ease-out', currentTime);
              }}
              onOpenProjectFile={handleOpenProjectFile}
              onOpenProjectModal={() => setProjectModalOpen(true)}
            />
            </Panel>

            <main className="flex-1 min-w-0 flex overflow-hidden">
              {(layout === 'split' || layout === 'visual') && (
                <LayoutContext.Provider value={{ project, activeFilePath, importModel, openFile: handleOpenProjectFile }}>
                <RealPreview version={savedCode}>
                <ErrorBoundary key={activeFilePath ?? 'plantilla'}>
                <ScrollContext.Provider value={{ nodes: parsedDoc.nodes, effects: scrollEffects, apply: applyScrollEffect }}>
                <Rig3DContext.Provider value={{ rigTracks, time: currentTime, target: model3D && model3D.format !== 'demo-rig' ? modelPath(model3D.name) : null }}>
                <VisualCanvas
                  nodes={parsedDoc.nodes}
                  selectedNodeId={selectedNodeId}
                  uiLib={uiLib}
                  framework={framework}
                  tracks={tracks}
                  currentTime={currentTime}
                  dragMode={dragMode}
                  canvasTheme={canvasTheme}
                  onChangeDragMode={setDragMode}
                  onChangeCanvasTheme={setCanvasTheme}
                  onSelectNode={setSelectedNodeId}
                  onUpdateNode={handleUpdateNode}
                  onMoveNode={handleMoveNode}
                  onDeleteNode={handleDeleteNode}
                  onDuplicateNode={handleDuplicateNode}
                  onUpsertKeyframe={handleUpsertKeyframe}
                  onExpandAnimation={handleExpandAnimation}
                  onDropPaletteItem={(type, parentId) => handleAddPaletteItem(type, parentId)}
                />
                </Rig3DContext.Provider>
                </ScrollContext.Provider>
                </ErrorBoundary>
                </RealPreview>
                </LayoutContext.Provider>
              )}
              {(layout === 'split' || layout === 'code') && (
                <CodeFrame split={layout === 'split'}>
                <div className="flex-1 min-h-0 flex">
                <CodeEditorPanel
                  code={draftCode}
                  framework={framework}
                  uiLib={uiLib}
                  activeFilePath={activeFilePath}
                  isDirty={isDirty}
                  onChangeCode={handleCodeChange}
                />
                </div>
                {!activeFilePath && (
                  <Panel id="anim-code" title="CSS de animación" side="bottom" size={220} min={120}>
                  <AnimationCodePanel
                    tracks={tracks.filter((t) => !t.nodeId.startsWith('rig:'))}
                    duration={duration}
                    loop={loop}
                    onApply={(next) => {
                      setDuration(next.duration);
                      setLoop(next.loop);
                      setTracks((prev) => prev.map((t) => next.tracks.find((n) => n.nodeId === t.nodeId) ?? t));
                    }}
                  />
                  </Panel>
                )}
                </CodeFrame>
              )}
            </main>

            <Panel id="inspector" title="Propiedades" side="right" size={288} max={560}>
            <InspectorPanel
              motion3d={{
                rigTracks,
                bones: model3D?.bones ?? [],
                onUpsert: (target, isBone, values, time) => handleUpsertRigKeyframe(target, isBone, values, 'ease-out', time),
                onDelete: (target, kfId) => handleDeleteKeyframe(`rig:${target}`, kfId),
                onSeek: (t) => { setIsPlaying(false); setCurrentTime(t); },
              }}
              onTrackColor={handleTrackColor}
              onApplyPreset={handleApplyPreset}
              node={selectedNode}
              uiLib={uiLib}
              motionNode={pair ? pair.container : null}
              track={motionTrack}
              currentTime={currentTime}
              selectedKeyframeId={selectedKeyframeId}
              onUpdateNode={handleUpdateNode}
              onUpsertKeyframe={handleUpsertKeyframe}
              onUpdateTrackDelay={handleUpdateTrackDelay}
            />
            </Panel>
          </>
        ) : (
          <Viewport3D
            onAddToProject={handleAddModelToProject}
            currentTime={currentTime}
            duration={duration}
            modelInfo={model3D}
            rigTracks={rigTracks}
            onModelLoaded={(m) => {
              setModel3D(m);
              if (m.url) addModelLayer(m.name, m.url, m.format);
            }}
            onUpsertRigKeyframe={handleUpsertRigKeyframe}
            onReplaceRigTracks={setRigTracks}
            onChangeDuration={setDuration}
          />
        )}
      </div>

      <Panel id="timeline" title="Línea de tiempo" side="bottom" size={224} min={120}>
      <TimelinePanel
        tracks={timelineTracks}
        nodes={stageMode === '3d' ? [] : parsedDoc.nodes}
        effects={stageMode === '3d' ? [] : scrollEffects}
        onTrackSpeed={handleTrackSpeed}
        onEffectSpeed={(nodeId, speed) => saveScrollEffects(scrollEffects.map((e) => (e.nodeId === nodeId ? { ...e, speed } : e)))}
        onRemoveEffect={(nodeId) => saveScrollEffects(scrollEffects.filter((e) => e.nodeId !== nodeId))}
        selectedNode={stageMode === '3d' ? null : motionNode}
        selectedKeyframeId={selectedKeyframeId}
        currentTime={currentTime}
        duration={duration}
        isPlaying={isPlaying}
        loop={loop}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onStop={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onToggleLoop={() => setLoop((l) => !l)}
        onSeek={(t) => {
          setIsPlaying(false);
          setCurrentTime(t);
        }}
        onChangeDuration={setDuration}
        onAddTrackForSelected={() => motionNode && ensureTrackForNode(motionNode)}
        onAddKeyframe={addKeyframeAt}
        onExtend={extendTo}
        onRemoveTrack={(nodeId) => {
          if (nodeId.startsWith('rig:')) {
            const target = nodeId.slice(4);
            setRigTracks((prev) => prev.filter((t) => t.targetName !== target));
          } else {
            setTracks((prev) => prev.filter((t) => t.nodeId !== nodeId));
          }
        }}
        onSelectKeyframe={(nodeId, kfId, time) => {
          if (!nodeId.startsWith('rig:')) {
            setSelectedNodeId(nodeId);
          }
          setSelectedKeyframeId(kfId);
          setCurrentTime(time);
        }}
        onMoveKeyframe={(nodeId, kfId, newTime) => {
          if (nodeId.startsWith('rig:')) {
            const target = nodeId.slice(4);
            setRigTracks((prev) =>
              prev.map((tr) =>
                tr.targetName === target
                  ? {
                      ...tr,
                      keyframes: tr.keyframes
                        .map((k) => (k.id === kfId ? { ...k, time: newTime } : k))
                        .sort((a, b) => a.time - b.time),
                    }
                  : tr
              )
            );
            setCurrentTime(newTime);
          } else {
            handleMoveKeyframe(nodeId, kfId, newTime);
          }
        }}
        onDeleteKeyframe={handleDeleteKeyframe}
        mode3d={stageMode === '3d'}
      />
      </Panel>

      <ExportModal
        language={project?.language}
        locked={!!activeFilePath}
        doc={parsedDoc}
        framework={framework}
        uiLib={uiLib}
        open={exportOpen}
        tracks={tracks}
        rigTracks={rigTracks}
        modelInfo={model3D}
        duration={duration}
        loop={loop}
        onClose={() => setExportOpen(false)}
      />

      {projectNotice && (
        <div className="flex items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-100">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="flex-1">{projectNotice}</span>
          {project && isBrowserProjectPath(project.rootPath) && (
            <button
              onClick={handleReconnectProject}
              disabled={reconnecting}
              className="shrink-0 rounded-md bg-amber-400/20 px-2.5 py-1 font-medium text-amber-100 ring-1 ring-inset ring-amber-400/40 transition hover:bg-amber-400/30 disabled:opacity-50"
            >
              {reconnecting ? 'Reconectando…' : 'Reconectar carpeta'}
            </button>
          )}
          <button
            onClick={() => setProjectNotice(null)}
            className="shrink-0 rounded p-1 text-amber-200/70 transition hover:bg-amber-400/10 hover:text-amber-100"
            title="Cerrar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showStart && (
        <StartScreen
          onCreate={() => setCreating(true)}
          onOpen={() => setProjectModalOpen(true)}
          onOpenRecent={(p) => handleConfirmProject(p, p.detectedFramework, p.detectedUiLib)}
        />
      )}

      {creating && (
        <CreateProjectModal
          onClose={() => setCreating(false)}
          onBlank={() => { setCreating(false); setShowStart(false); }}
          onCreated={async (p) => {
            setCreating(false);
            await handleConfirmProject(p, p.detectedFramework, p.detectedUiLib);
            setProjectNotice(`Proyecto creado en: ${p.rootPath.replace('browser://', 'la carpeta elegida › ')}`);
          }}
        />
      )}

      <ProjectDetectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onConfirmProject={handleConfirmProject}
      />

      <McpInfoModal
        open={mcpModalOpen}
        mcpConnected={mcpConnected}
        onClose={() => setMcpModalOpen(false)}
      />
    </div>
  );
}
