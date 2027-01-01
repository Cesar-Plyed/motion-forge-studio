import { CAN_SAVE } from '../services/env';
import React from 'react';
import {
  Save,
  RotateCcw,
  FolderOpen,
  FilePlus,
  Sparkles,
  Code2,
  Eye,
  Layout,
  Check,
  AlertCircle,
  Zap,
  Bot,
  Box,
} from 'lucide-react';
import type {
  FrameworkId,
  ProjectInfo,
  StudioStageMode,
  UiLibraryId,
} from '../types/studio';
import { FRAMEWORK_LIST } from '../adapters/frameworks';
import { UI_LIBRARIES } from '../adapters/uiLibraries';
import { isDesktopRuntime } from '../services/localFs';

export type WorkspaceLayout = 'split' | 'visual' | 'code';

interface TopBarProps {
  framework: FrameworkId;
  uiLib: UiLibraryId;
  layout: WorkspaceLayout;
  stageMode: StudioStageMode;
  project: ProjectInfo | null;
  activeFilePath: string | null;
  isDirty: boolean;
  saveFeedback: string | null;
  mcpConnected: boolean;
  onChangeFramework: (fw: FrameworkId) => void;
  onChangeUiLib: (lib: UiLibraryId) => void;
  onChangeLayout: (layout: WorkspaceLayout) => void;
  onChangeStageMode: (mode: StudioStageMode) => void;
  onOpenProjectModal: () => void;
  onNewStandaloneView: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onDiscard: () => void;
  onOpenExportModal: () => void;
  onOpenMcpModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  framework,
  uiLib,
  layout,
  stageMode,
  project,
  activeFilePath,
  isDirty,
  saveFeedback,
  mcpConnected,
  onChangeFramework,
  onChangeUiLib,
  onChangeLayout,
  onChangeStageMode,
  onOpenProjectModal,
  onNewStandaloneView,
  onSave,
  onSaveAs,
  onDiscard,
  onOpenExportModal,
  onOpenMcpModal,
}) => {
  const desktop = isDesktopRuntime();
  // Sin archivo, guardar usa la lista «Guardados» y funciona en cualquier entorno.
  const canSave = CAN_SAVE || !activeFilePath;

  return (
    <header className="h-13 bg-studio-panel border-b border-studio-border px-3 py-2 flex items-center justify-between gap-2.5 shrink-0 select-none">
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="flex items-center gap-2 cursor-pointer"
          role="button"
          tabIndex={0}
          title="Ir al panel de proyectos"
          onClick={() => window.dispatchEvent(new Event('mf-home'))}
          onKeyDown={(e) => e.key === 'Enter' && window.dispatchEvent(new Event('mf-home'))}
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5">
              <span>MotionForge</span>
              {desktop && (
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium inline-flex items-center gap-0.5"
                  title="Ejecutándose como app nativa Tauri v2 (Rust)"
                >
                  <Zap className="w-2.5 h-2.5" />
                  Tauri
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400 truncate max-w-[120px]">
              {project ? project.projectName : 'Vista Independiente'}
            </div>
          </div>
        </div>

        <div className="h-5 w-px bg-studio-border" />

        <button
          onClick={onOpenProjectModal}
          className="px-2.5 py-1.5 text-xs rounded-md bg-studio-elevated hover:bg-slate-700 text-slate-200 border border-studio-border flex items-center gap-1.5 transition"
          title="Abrir proyecto local y detectar framework"
        >
          <FolderOpen className="w-3.5 h-3.5 text-indigo-400" />
          <span>Proyecto</span>
        </button>

        <button
          onClick={onNewStandaloneView}
          className="px-2.5 py-1.5 text-xs rounded-md bg-studio-elevated hover:bg-slate-700 text-slate-200 border border-studio-border flex items-center gap-1.5 transition"
          title="Crear vista aparte sin proyecto"
        >
          <FilePlus className="w-3.5 h-3.5 text-emerald-400" />
          <span>Vista Aparte</span>
        </button>

        {/* 2D DOM vs 3D Three.js Stage Toggle */}
        <div className="flex items-center bg-studio-bg p-0.5 rounded-lg border border-studio-border">
          <button
            onClick={() => onChangeStageMode('2d')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition ${
              stageMode === '2d'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Editor Visual HTML/JSX/CSS"
          >
            <Layout className="w-3 h-3" />
            <span>2D UI</span>
          </button>
          <button
            onClick={() => onChangeStageMode('3d')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition ${
              stageMode === '3d'
                ? 'bg-cyan-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Importar objetos 3D (.glb/.gltf/.fbx/.obj) y animar Rig"
          >
            <Box className="w-3 h-3" />
            <span>3D Rig</span>
          </button>
        </div>

        {stageMode === '2d' && (
          <>
            <select
              value={framework}
              onChange={(e) => onChangeFramework(e.target.value as FrameworkId)}
              className="bg-studio-elevated border border-studio-border text-xs text-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:border-indigo-500"
              title="Framework de código"
            >
              {FRAMEWORK_LIST.map((fw) => (
                <option key={fw.id} value={fw.id}>
                  {fw.label} ({fw.extension})
                </option>
              ))}
            </select>

            <select
              value={uiLib}
              onChange={(e) => onChangeUiLib(e.target.value as UiLibraryId)}
              className="bg-studio-elevated border border-studio-border text-xs text-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:border-indigo-500"
              title="Librería CSS / UI"
            >
              {Object.values(UI_LIBRARIES).map((lib) => (
                <option key={lib.id} value={lib.id}>
                  {lib.label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {stageMode === '2d' && (
        <div className="hidden 2xl:flex items-center bg-studio-bg p-0.5 rounded-lg border border-studio-border">
          <button
            onClick={() => onChangeLayout('visual')}
            className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition ${
              layout === 'visual' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Visual
          </button>
          <button
            onClick={() => onChangeLayout('split')}
            className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition ${
              layout === 'split' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layout className="w-3.5 h-3.5" />
            Dividido
          </button>
          <button
            onClick={() => onChangeLayout('code')}
            className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition ${
              layout === 'code' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Código
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 shrink-0">
        {saveFeedback && (
          <span className="text-[11px] text-emerald-400 flex items-center gap-1 mr-1">
            <Check className="w-3.5 h-3.5" />
            {saveFeedback}
          </span>
        )}

        <button
          onClick={onOpenMcpModal}
          className="px-2.5 py-1.5 text-xs rounded-md bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-200 border border-emerald-500/35 flex items-center gap-1.5 transition"
          title="Configurar servidor MCP para que una IA local controle MotionForge Studio"
        >
          <Bot className="w-3.5 h-3.5 text-emerald-400" />
          <span>MCP IA</span>
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              mcpConnected ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
        </button>

        <button
          onClick={onOpenExportModal}
          className="px-2.5 py-1.5 text-xs rounded-md bg-violet-600/20 hover:bg-violet-600/30 text-violet-200 border border-violet-500/40 flex items-center gap-1.5 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Exportar Animación</span>
        </button>

        {isDirty && (
          <button
            onClick={onDiscard}
            className="px-2 py-1.5 text-xs rounded-md bg-studio-elevated hover:bg-rose-950/60 text-slate-300 hover:text-rose-200 border border-studio-border flex items-center gap-1 transition"
            title="Descartar cambios del borrador"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}

        {!activeFilePath && (
          <button onClick={onSaveAs} className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800">
            Guardar como…
          </button>
        )}

        <button
          onClick={onSave}
          disabled={!canSave}
          className={`disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 transition ${
            isDirty
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
              : 'bg-studio-elevated text-slate-400 border border-studio-border hover:text-slate-200'
          }`}
          title={
            !canSave
              ? 'Guardar solo funciona ejecutando la app localmente'
              : activeFilePath
              ? `Guardar cambios en disco: ${activeFilePath} (Ctrl+S)`
              : 'Confirmar y guardar borrador (Ctrl+S)'
          }
        >
          {isDirty ? <AlertCircle className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
          <span>{!canSave ? 'Guardar (solo local)' : isDirty ? 'Guardar cambios' : 'Guardado'}</span>
        </button>
      </div>
    </header>
  );
};
