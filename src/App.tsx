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

export default function App() {
  const [framework, setFramework] = useState<FrameworkId>('react');
  const [uiLib, setUiLib] = useState<UiLibraryId>('tailwind');
  const [layout, setLayout] = useState<WorkspaceLayout>('split');
  const [stageMode, setStageMode] = useState<StudioStageMode>('2d');
  const [dragMode, setDragMode] = useState<CanvasDragMode>('layout');
  const [canvasTheme, setCanvasTheme] = useState<CanvasThemeMode>('dark');

  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [projectNotice, setProjectNotice] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  const initialCode = useMemo(
    () => FRAMEWORK_ADAPTERS['react'].createStarterTemplate('tailwind'),
    []
  );
  const [savedCode, setSavedCode] = useState<string>(initialCode);
  const [draftCode, setDraftCode] = useState<string>(initialCode);
  const [parsedDoc, setParsedDoc] = useState<ParsedDocument>(() =>
    parseCodeToNodes(initialCode, 'react')
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('node-hero-card');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [tracks, setTracks] = useState<AnimationTrack[]>(() => createDefaultTracks());
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(3);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(true);

  // 3D Rig & Model state
  const [model3D, setModel3D] = useState<ImportedModel3D | null>(null);
  const [rigTracks, setRigTracks] = useState<RigTrack[]>([]);

  const [exportOpen, setExportOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [mcpConnected, setMcpConnected] = useState(false);

  const isDirty = draftCode !== savedCode;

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

  const handleSave = async () => {
    if (!CAN_SAVE) return;
    try {
      if (activeFilePath) {
        const res = await writeLocalFile(activeFilePath, draftCode);
        if ('downloaded' in res) {
          alert('Tu navegador no permite guardar en tu carpeta, así que se descargó el archivo. Para guardar directo usa Chrome o Edge y abre la carpeta, o usa la app de escritorio.');
          setSaveFeedback('Archivo descargado');
        } else setSaveFeedback('Guardado en disco');
      } else {
        setSaveFeedback('Borrador consolidado');
      }
      setSavedCode(draftCode);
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

  const [showStart, setShowStart] = useState(true);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const home = () => setShowStart(true);
    window.addEventListener('mf-home', home);
    return () => window.removeEventListener('mf-home', home);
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
    const node = nodeFor(id);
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

  const handleCodeChange = (nextCode: string) => {
    setDraftCode(nextCode);
    const reparsed = parseCodeToNodes(nextCode, framework);
    setParsedDoc(reparsed);
  };

  const handleDiscard = () => {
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
    setTracks(createDefaultTracks());
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const loadStandaloneTemplate = (fw: FrameworkId, lib: UiLibraryId) => {
    setProject(null);
    applyTemplate(fw, lib);
  };

  const handleChangeFramework = (nextFw: FrameworkId) => {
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

  // Prefer a real view over a layout partial so opening a project shows a page.
  const loadProjectFile = async (
    info: ProjectInfo,
    relativePath: string,
    currentFw: FrameworkId
  ) => {
    const sep = info.rootPath.includes('\\') ? '\\' : '/';
    const fullPath = `${info.rootPath}${sep}${relativePath.replace(/\//g, sep)}`;
    const fileFramework = frameworkForFile(relativePath, currentFw);
    const { content } = await readLocalFile(fullPath);
    setActiveFilePath(fullPath);
    setSavedCode(content);
    setDraftCode(content);
    const parsed = parseCodeToNodes(content, fileFramework);
    setFramework(fileFramework);
    setParsedDoc(parsed);
    setSelectedNodeId(parsed.nodes[0]?.id ?? null);
    setTracks([]);
    setCurrentTime(0);
    setProjectNotice(null);
  };

  const handleConfirmProject = async (info: ProjectInfo, fw: FrameworkId, lib: UiLibraryId) => {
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

  const handleOpenProjectFile = async (relativePath: string) => {
    if (!project) return;
    if (isDirty && !confirm('Tienes cambios sin guardar. ¿Abrir otro archivo y descartarlos?')) {
      return;
    }
    try {
      await loadProjectFile(project, relativePath, framework);
    } catch (err) {
      setProjectNotice(err instanceof Error ? err.message : 'No se pudo abrir el archivo.');
    }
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

  const ensureTrackForNode = (node: CanvasNode) => {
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

    const expandedValues: KeyframeValues = isAtRest
      ? { x: 24, y: -12, scale: 1.05, rotate: 0, opacity: 1 }
      : { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };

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

  const handleDeleteKeyframe = (nodeId: string, kfId: string) => {
    setTracks((prev) =>
      prev.map((tr) =>
        tr.nodeId === nodeId
          ? { ...tr, keyframes: tr.keyframes.filter((k) => k.id !== kfId) }
          : tr
      )
    );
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
          const { filePath, content } = await readLocalFile(rawPath);
          setActiveFilePath(filePath);
          setSavedCode(content);
          setDraftCode(content);
          const parsed = parseCodeToNodes(content, snap.framework);
          setParsedDoc(parsed);
          setSelectedNodeId(parsed.nodes[0]?.id ?? null);
          setTracks([]);
          setCurrentTime(0);
          return { ok: true, filePath };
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

  const selectedTrack = useMemo(
    () => tracks.find((t) => t.nodeId === selectedNodeId) ?? null,
    [tracks, selectedNodeId]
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

  return (
    <div className="h-screen w-screen flex flex-col bg-studio-bg text-slate-100 overflow-hidden">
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
        onDiscard={handleDiscard}
        onOpenExportModal={() => setExportOpen(true)}
        onOpenMcpModal={() => setMcpModalOpen(true)}
      />

      <div className="flex-1 flex overflow-hidden">
        {stageMode === '2d' ? (
          <>
            <LeftSidebar
              nodes={parsedDoc.nodes}
              selectedNodeId={selectedNodeId}
              animatedNodeIds={animatedNodeIds}
              currentTime={currentTime}
              project={project}
              activeFilePath={activeFilePath}
              onSelectNode={setSelectedNodeId}
              onDeleteNode={handleDeleteNode}
              onDuplicateNode={handleDuplicateNode}
              onReorderNodes={handleReorderNodes}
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

            <main className="flex-1 flex overflow-hidden">
              {(layout === 'split' || layout === 'visual') && (
                <LayoutContext.Provider value={{ project, activeFilePath, importModel }}>
                <RealPreview version={savedCode}>
                <ErrorBoundary key={activeFilePath ?? 'plantilla'}>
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
                  onDeleteNode={handleDeleteNode}
                  onDuplicateNode={handleDuplicateNode}
                  onUpsertKeyframe={handleUpsertKeyframe}
                  onExpandAnimation={handleExpandAnimation}
                  onDropPaletteItem={(type, parentId) => handleAddPaletteItem(type, parentId)}
                />
                </ErrorBoundary>
                </RealPreview>
                </LayoutContext.Provider>
              )}
              {(layout === 'split' || layout === 'code') && (
                <div className="flex-1 min-w-[290px] min-h-0 flex flex-col">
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
                )}
                </div>
              )}
            </main>

            <InspectorPanel
              node={selectedNode}
              uiLib={uiLib}
              track={selectedTrack}
              currentTime={currentTime}
              selectedKeyframeId={selectedKeyframeId}
              onUpdateNode={handleUpdateNode}
              onUpsertKeyframe={handleUpsertKeyframe}
              onUpdateTrackDelay={handleUpdateTrackDelay}
            />
          </>
        ) : (
          <Viewport3D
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

      <TimelinePanel
        tracks={combinedTimelineTracks}
        selectedNode={selectedNode}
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
        onAddTrackForSelected={() => selectedNode && ensureTrackForNode(selectedNode)}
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
        onDeleteKeyframe={(nodeId, kfId) => {
          if (nodeId.startsWith('rig:')) {
            const target = nodeId.slice(4);
            setRigTracks((prev) =>
              prev.map((tr) =>
                tr.targetName === target
                  ? { ...tr, keyframes: tr.keyframes.filter((k) => k.id !== kfId) }
                  : tr
              )
            );
          } else {
            handleDeleteKeyframe(nodeId, kfId);
          }
        }}
      />

      <ExportModal
        language={project?.language}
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
