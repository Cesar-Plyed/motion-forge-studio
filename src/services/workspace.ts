import type {
  AnimationTrack, CanvasDragMode, CanvasNode, CanvasThemeMode, FrameworkId, ImportedModel3D,
  ProjectInfo, RigTrack, StudioStageMode, UiLibraryId,
} from '../types/studio';
import type { ParsedDocument } from '../engine/domParser';
import type { WorkspaceLayout } from '../components/TopBar';
import { writeAnimations } from '../engine/animApply';
import { writeLocalFile } from './localFs';
import { modelPaths, write3d } from '../exporters/model3dBlock';
import { modelPath } from './models';
import { publishModels } from './publish3d';

/** Todo lo que necesita una pestaña para volver a dibujarse igual. */
export interface WorkspaceState {
  framework: FrameworkId;
  uiLib: UiLibraryId;
  layout: WorkspaceLayout;
  stageMode: StudioStageMode;
  dragMode: CanvasDragMode;
  canvasTheme: CanvasThemeMode;
  project: ProjectInfo | null;
  activeFilePath: string | null;
  savedCode: string;
  draftCode: string;
  parsedDoc: ParsedDocument;
  selectedNodeId: string | null;
  tracks: AnimationTrack[];
  rigTracks: RigTrack[];
  duration: number;
  loop: boolean;
  currentTime: number;
  savedAnim: string;
  showStart: boolean;
  draftId: string;
  model3D: ImportedModel3D | null;
  /** Solo al abrir una pestaña nueva. */
  pendingFile?: string;
  pendingProject?: boolean;
}

type Anim = Pick<WorkspaceState, 'tracks' | 'duration' | 'loop' | 'rigTracks'>;
export const animKey = (s: Anim) => JSON.stringify([s.tracks, s.duration, s.loop, s.rigTracks]);

export const isDirtyState = (s?: Partial<WorkspaceState>) =>
  !!s && !s.showStart && s.savedAnim !== undefined &&
  (s.draftCode !== s.savedCode || s.savedAnim !== animKey(s as Anim));

const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; }
};

// Los ids de un archivo pueden cambiar al releerlo: las pistas se guardan por posición.
const paths = (nodes: CanvasNode[], prefix = '@'): [string, string][] =>
  nodes.flatMap((n, i) => [[n.id, `${prefix}${i}`] as [string, string], ...paths(n.children, `${prefix}${i}.`)]);

export function loadAnim(path: string, nodes: CanvasNode[]) {
  const saved = read<Anim | null>(`mf-anim:${path}`, null);
  if (!saved) return null;
  const ids = new Map(paths(nodes).map(([id, p]) => [p, id]));
  return { ...saved, tracks: saved.tracks.map((t) => ({ ...t, nodeId: ids.get(t.nodeId) ?? t.nodeId })) };
}

export interface Draft { id: string; name: string; state: WorkspaceState }
export const readDrafts = () => read<Draft[]>('mf-drafts', []);
export const writeDrafts = (list: Draft[]) => localStorage.setItem('mf-drafts', JSON.stringify(list));

/** Guarda en disco (con sus animaciones) o, sin archivo, en «Guardados» de este navegador. */
/** El código tal como debe quedar en disco: animaciones y modelos 3D incluidos. */
export function buildFile(s: WorkspaceState, fileName: string) {
  const data = { tracks: s.tracks, duration: s.duration, loop: s.loop, rigTracks: s.rigTracks };
  const file = writeAnimations(s.draftCode, s.framework, s.parsedDoc.nodes, data);
  const target = s.model3D && s.model3D.format !== 'demo-rig' ? modelPath(s.model3D.name) : null;
  const typed = /\.tsx$/i.test(fileName);
  return { ...file, code: write3d(file.code, s.framework, s.parsedDoc.nodes, { ...data, target }, typed), typed };
}

export async function persistWorkspace(s: WorkspaceState): Promise<{ downloaded?: boolean; code?: string; failed?: boolean; notice?: string | null }> {
  if (s.activeFilePath) {
    const data = { tracks: s.tracks, duration: s.duration, loop: s.loop, rigTracks: s.rigTracks };
    const { typed, ...file } = buildFile(s, s.activeFilePath);
    const res = await writeLocalFile(s.activeFilePath, file.code);
    const notice = s.framework === 'react' ? await publishModels(s.project, modelPaths(s.parsedDoc.nodes), typed) : null;
    const at = new Map(paths(s.parsedDoc.nodes));
    const anim: Anim = {
      tracks: s.tracks.map((t) => ({ ...t, nodeId: at.get(t.nodeId) ?? t.nodeId })),
      duration: s.duration, loop: s.loop, rigTracks: s.rigTracks,
    };
    localStorage.setItem(`mf-anim:${s.activeFilePath}`, JSON.stringify(anim));
    return { ...res, ...file, notice };
  }
  const saved: WorkspaceState = { ...s, model3D: null, savedCode: s.draftCode, savedAnim: animKey(s) };
  const name = `${s.parsedDoc.nodes[0]?.text?.slice(0, 20) || 'Vista aparte'} · ${new Date().toLocaleString()}`;
  writeDrafts([{ id: s.draftId, name, state: saved }, ...readDrafts().filter((d) => d.id !== s.draftId)]);
  return {};
}
