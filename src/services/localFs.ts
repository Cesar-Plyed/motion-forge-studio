import { detectLanguage, isJsView, LANGUAGE_NAME } from './language';
import { CAN_SAVE } from './env';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open as openNativeDialog } from '@tauri-apps/plugin-dialog';
import type { FrameworkId, ProjectInfo, UiLibraryId } from '../types/studio';

export function isDesktopRuntime(): boolean {
  try {
    return isTauri();
  } catch {
    return false;
  }
}

export function supportsBrowserDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

// Registry for projects opened via browser File System Access API or <input webkitdirectory>
interface BrowserProjectEntry {
  dirHandle?: FileSystemDirectoryHandle;
  fileHandles: Map<string, FileSystemFileHandle>;
  memoryFiles: Map<string, string>;
}

const REGISTRY_KEY = '__mf_browser_projects__';

// Vite HMR re-evaluates this module on every edit; keeping the map on window makes the
// folder session survive hot reloads instead of dying with the module instance.
function browserProjectRegistry(): Map<string, BrowserProjectEntry> {
  if (typeof window === 'undefined') return new Map();
  const store = window as unknown as Record<string, unknown>;
  const existing = store[REGISTRY_KEY];
  if (existing instanceof Map) return existing as Map<string, BrowserProjectEntry>;
  const created = new Map<string, BrowserProjectEntry>();
  store[REGISTRY_KEY] = created;
  return created;
}

const browserProjects = browserProjectRegistry();

const HANDLE_DB = 'mf-browser-fs';
const HANDLE_STORE = 'handles';

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(HANDLE_DB, 1);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(HANDLE_STORE)) {
        req.result.createObjectStore(HANDLE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
}

async function persistDirHandle(rootKey: string, handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(HANDLE_STORE, 'readwrite');
        tx.objectStore(HANDLE_STORE).put(handle, rootKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } finally {
    db.close();
  }
}

const persistFiles = (rootKey: string, files: Map<string, string>) =>
  persistDirHandle(`files:${rootKey}`, files as unknown as FileSystemDirectoryHandle);

async function readDirHandle(rootKey: string): Promise<FileSystemDirectoryHandle | null> {
  const db = await openHandleDb();
  if (!db) return null;
  try {
    return await new Promise<FileSystemDirectoryHandle | null>((resolve) => {
      try {
        const tx = db.transaction(HANDLE_STORE, 'readonly');
        const req = tx.objectStore(HANDLE_STORE).get(rootKey);
        req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } finally {
    db.close();
  }
}

type PermissionHandle = FileSystemDirectoryHandle & {
  queryPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

export function isBrowserProjectPath(rootPath: string): boolean {
  return rootPath.startsWith('browser://');
}

export type BrowserReconnectResult = 'ok' | 'cancelled' | 'mismatch' | 'unsupported';

// Re-binds a folder picked with showDirectoryPicker after a reload. Must run inside a
// user gesture: Chrome only allows requestPermission/showDirectoryPicker from a click.
export async function reconnectBrowserProject(
  rootPath: string
): Promise<BrowserReconnectResult> {
  if (!isBrowserProjectPath(rootPath)) return 'ok';
  if (browserProjects.has(rootPath)) return 'ok';
  if (await restoreBrowserProject(rootPath)) return 'ok';
  if (!supportsBrowserDirectoryPicker()) return 'unsupported';

  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;

  let dirHandle: FileSystemDirectoryHandle;
  try {
    dirHandle = await picker({ mode: 'readwrite' });
  } catch {
    return 'cancelled';
  }

  const rootKey = `browser://${dirHandle.name}`;
  if (rootKey !== rootPath) return 'mismatch';
  try {
    const { entry } = await buildBrowserEntry(dirHandle);
    browserProjects.set(rootKey, entry);
    await persistDirHandle(rootKey, dirHandle);
    return 'ok';
  } catch {
    return 'mismatch';
  }
}

export async function browserDirectory(rootKey: string): Promise<any> {
  const handle: any = await readDirHandle(rootKey);
  return handle?.getDirectoryHandle ? handle : null;
}
export function registerHandle(rootKey: string, relPath: string, handle: FileSystemFileHandle) {
  browserProjects.get(rootKey)?.fileHandles.set(relPath, handle);
}

async function restoreBrowserProject(rootKey: string): Promise<BrowserProjectEntry | null> {
  // Firefox no entrega handles: se recupera la copia de los archivos guardada en IndexedDB.
  const files: unknown = await readDirHandle(`files:${rootKey}`);
  if (files instanceof Map) {
    const copy = { fileHandles: new Map(), memoryFiles: files as Map<string, string> };
    browserProjects.set(rootKey, copy);
    return copy;
  }
  const handle = (await readDirHandle(rootKey)) as PermissionHandle | null;
  if (!handle) return null;
  try {
    const opts = { mode: 'readwrite' as const };
    const current = handle.queryPermission ? await handle.queryPermission(opts) : 'granted';
    if (current !== 'granted') {
      const asked = handle.requestPermission ? await handle.requestPermission(opts) : 'denied';
      if (asked !== 'granted') return null;
    }
    const { entry } = await buildBrowserEntry(handle);
    browserProjects.set(rootKey, entry);
    return entry;
  } catch {
    return null;
  }
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'release',
  '.next',
  '.nuxt',
  'vendor',
  '.angular',
  'target',
  'storage',
  'src-tauri',
]);

const VIEW_EXTENSIONS = [
  '.tsx',
  '.jsx',
  '.vue',
  '.astro',
  '.component.html',
  '.html',
];

function inferStackFromFiles(
  projectName: string,
  rootPath: string,
  files: string[],
  metaFiles: Record<string, string>
): ProjectInfo {
  let detectedFramework: FrameworkId = 'html';
  let detectedUiLib: UiLibraryId = 'tailwind';
  const signals: string[] = [];

  let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } | null =
    null;
  if (metaFiles['package.json']) {
    try {
      pkg = JSON.parse(metaFiles['package.json']);
    } catch {
      pkg = null;
    }
  }

  const allDeps: Record<string, string> = {
    ...(pkg?.dependencies ?? {}),
    ...(pkg?.devDependencies ?? {}),
  };
  const depKeys = Object.keys(allDeps);

  if (detectedFramework === 'html') {
    if (
      allDeps['astro'] ||
      metaFiles['astro.config.mjs'] !== undefined ||
      metaFiles['astro.config.ts'] !== undefined
    ) {
      detectedFramework = 'astro';
      signals.push('Astro detectado en package.json / astro.config');
    } else if (allDeps['@angular/core'] || metaFiles['angular.json'] !== undefined) {
      detectedFramework = 'angular';
      signals.push('Angular detectado (@angular/core / angular.json)');
    } else if (allDeps['vue'] || allDeps['nuxt']) {
      detectedFramework = 'vue';
      signals.push('Vue detectado en package.json');
    } else if (allDeps['react'] || allDeps['next']) {
      detectedFramework = 'react';
      signals.push('React detectado en package.json');
    }
  }

  const hasComponentsJson = metaFiles['components.json'] !== undefined;
  const hasRadix = depKeys.some((k) => k.startsWith('@radix-ui/'));
  const hasCvaOrTwMerge = Boolean(allDeps['class-variance-authority'] || allDeps['tailwind-merge']);

  if (hasComponentsJson || (hasRadix && hasCvaOrTwMerge)) {
    detectedUiLib = 'shadcn';
    signals.push(
      hasComponentsJson
        ? 'shadcn/ui detectado (components.json)'
        : 'shadcn/ui detectado (@radix-ui + class-variance-authority/tailwind-merge)'
    );
  } else if (allDeps['bulma'] || allDeps['buefy']) {
    detectedUiLib = 'bulma';
    signals.push('Bulma CSS detectado en package.json');
  } else if (allDeps['@mui/material']) {
    detectedUiLib = 'mui';
    signals.push('Material-UI (@mui/material) detectado');
  } else if (allDeps['bootstrap']) {
    detectedUiLib = 'bootstrap';
    signals.push('Bootstrap 5+ detectado en package.json');
  } else if (
    allDeps['tailwindcss'] ||
    metaFiles['tailwind.config.js'] !== undefined ||
    metaFiles['tailwind.config.ts'] !== undefined
  ) {
    detectedUiLib = 'tailwind';
    signals.push('Tailwind CSS detectado');
  }

  if (signals.length === 0) {
    signals.push('No se detectó framework específico; se sugiere HTML puro.');
  }

  const language = detectLanguage(files, metaFiles['package.json'], !!metaFiles['tsconfig.json']);
  signals.push(`Lenguaje: ${LANGUAGE_NAME[language]}`);

  return {
    language,
    rootPath,
    projectName,
    detectedFramework,
    detectedUiLib,
    signals,
    files: files.sort(),
  };
}

const META_TARGETS = new Set([
  'package.json',
  'composer.json',
  'artisan',
  'components.json',
  'angular.json',
  'tsconfig.json',
  'astro.config.mjs',
  'astro.config.ts',
  'tailwind.config.js',
  'tailwind.config.ts',
]);

async function buildBrowserEntry(
  dirHandle: FileSystemDirectoryHandle
): Promise<{ entry: BrowserProjectEntry; viewFiles: string[]; metaFiles: Record<string, string> }> {
  const entry: BrowserProjectEntry = {
    dirHandle,
    fileHandles: new Map(),
    memoryFiles: new Map(),
  };
  const viewFiles: string[] = [];
  const metaFiles: Record<string, string> = {};

  async function walk(handle: FileSystemDirectoryHandle, prefix: string) {
    if (viewFiles.length >= 2000) return;
    const iter = (
      handle as unknown as {
        entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
      }
    ).entries();

    for await (const [name, child] of iter) {
      if (viewFiles.length >= 2000) break;
      const relPath = prefix ? `${prefix}/${name}` : name;

      if (child.kind === 'directory') {
        if (!IGNORED_DIRS.has(name) && !name.startsWith('.')) {
          await walk(child as FileSystemDirectoryHandle, relPath);
        }
      } else if (child.kind === 'file') {
        const fileHandle = child as FileSystemFileHandle;
        if (!prefix && META_TARGETS.has(name)) {
          try {
            const f = await fileHandle.getFile();
            metaFiles[name] = await f.text();
          } catch {
            // ignore unreadable meta file
          }
        }
        const lower = name.toLowerCase();
        if ((VIEW_EXTENSIONS.some((ext) => lower.endsWith(ext)) || isJsView(relPath))) {
          viewFiles.push(relPath);
          entry.fileHandles.set(relPath, fileHandle);
        }
      }
    }
  }

  await walk(dirHandle, '');
  return { entry, viewFiles, metaFiles };
}

export async function pickBrowserDirectory(): Promise<ProjectInfo | null> {
  if (!supportsBrowserDirectoryPicker()) {
    throw new Error(
      'Tu navegador no soporta showDirectoryPicker. Usa Chrome/Edge o selecciona archivos con el selector alternativo.'
    );
  }

  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;

  const dirHandle = await picker({ mode: 'readwrite' });
  const rootKey = `browser://${dirHandle.name}`;
  const { entry, viewFiles, metaFiles } = await buildBrowserEntry(dirHandle);

  browserProjects.set(rootKey, entry);
  await persistDirHandle(rootKey, dirHandle);

  return inferStackFromFiles(dirHandle.name, rootKey, viewFiles, metaFiles);
}

/** Escribe un proyecto nuevo dentro de la carpeta elegida, sin sobrescribir, y lo abre. */
export async function createInHandle(
  parent: FileSystemDirectoryHandle, name: string, files: Record<string, string>
): Promise<ProjectInfo> {
  const root: any = await parent.getDirectoryHandle(name, { create: true });
  for await (const _ of root.keys()) throw new Error(`La carpeta «${name}» ya existe y no está vacía.`);
  for (const [rel, content] of Object.entries(files)) {
    const parts = rel.split('/');
    let dir = root;
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
    const out = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
    await out.write(content);
    await out.close();
  }
  const rootKey = `browser://${name}`;
  const { entry, viewFiles, metaFiles } = await buildBrowserEntry(root);
  browserProjects.set(rootKey, entry);
  await persistDirHandle(rootKey, root);
  return inferStackFromFiles(name, rootKey, viewFiles, metaFiles);
}

export async function loadBrowserFileList(fileList: FileList): Promise<ProjectInfo | null> {
  const arr = Array.from(fileList);
  if (arr.length === 0) return null;

  const firstRel = (arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || arr[0].name;
  const projectName = firstRel.includes('/') ? firstRel.split('/')[0] : 'proyecto-web';
  const rootKey = `browser://${projectName}`;

  const entry: BrowserProjectEntry = {
    fileHandles: new Map(),
    memoryFiles: new Map(),
  };

  const viewFiles: string[] = [];
  const metaFiles: Record<string, string> = {};
  const metaTargets = new Set([
    'package.json',
    'composer.json',
    'artisan',
    'components.json',
    'angular.json',
    'astro.config.mjs',
    'astro.config.ts',
    'tailwind.config.js',
    'tailwind.config.ts',
  ]);

  for (const file of arr) {
    const rawRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const parts = rawRel.split('/');
    const relPath = parts.length > 1 ? parts.slice(1).join('/') : rawRel;

    if (parts.some((p) => IGNORED_DIRS.has(p) || p.startsWith('.'))) {
      continue;
    }

    if (!relPath.includes('/') && metaTargets.has(relPath)) {
      metaFiles[relPath] = await file.text();
    }

    const lower = relPath.toLowerCase();
    if ((VIEW_EXTENSIONS.some((ext) => lower.endsWith(ext)) || isJsView(relPath)) && viewFiles.length < 2000) {
      viewFiles.push(relPath);
      entry.memoryFiles.set(relPath, await file.text());
    }
  }

  browserProjects.set(rootKey, entry);
  await persistFiles(rootKey, entry.memoryFiles);
  return inferStackFromFiles(projectName, rootKey, viewFiles, metaFiles);
}

export async function pickLocalDirectory(): Promise<string | null> {
  if (!isDesktopRuntime()) return null;
  const selected = await openNativeDialog({
    directory: true,
    multiple: false,
    title: 'Selecciona la carpeta de tu proyecto',
  });
  if (typeof selected === 'string') return selected;
  return null;
}

export async function detectLocalProject(dirPath: string): Promise<ProjectInfo> {
  const info = await detectStack(dirPath);
  const read = (name: string) => readLocalFile(`${info.rootPath}/${name}`).then((r) => r.content, () => '');
  const language = detectLanguage(info.files, await read('package.json'), !!(await read('tsconfig.json')));
  return { ...info, language, signals: [...info.signals, `Lenguaje: ${LANGUAGE_NAME[language]}`] };
}

async function detectStack(dirPath: string): Promise<ProjectInfo> {
  if (isDesktopRuntime()) {
    return await invoke<ProjectInfo>('detect_project', { dirPath });
  }
  const res = await fetch('/api/fs/detect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dirPath }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'No se pudo analizar la carpeta del proyecto.');
  return data as ProjectInfo;
}

function parseBrowserVirtualPath(filePath: string): { rootKey: string; relPath: string } | null {
  if (!filePath.startsWith('browser://')) return null;
  const withoutScheme = filePath.slice('browser://'.length);
  const slashIdx = withoutScheme.indexOf('/');
  if (slashIdx === -1) return null;
  const projName = withoutScheme.slice(0, slashIdx);
  const relPath = withoutScheme.slice(slashIdx + 1).replace(/\\/g, '/');
  return { rootKey: `browser://${projName}`, relPath };
}

const EXPIRED_BROWSER_SESSION =
  'La carpeta del navegador ya no está vinculada a esta página (se recargó o se niegó el permiso). ' +
  'Vuelve a abrirla con "Abrir proyecto" y selecciona la misma carpeta.';

export async function readLocalFile(filePath: string): Promise<{ filePath: string; content: string }> {
  const virtual = parseBrowserVirtualPath(filePath);
  if (virtual) {
    const proj = browserProjects.get(virtual.rootKey) ?? (await restoreBrowserProject(virtual.rootKey));
    if (!proj) throw new Error(EXPIRED_BROWSER_SESSION);
    const handle = proj.fileHandles.get(virtual.relPath);
    if (handle) {
      const f = await handle.getFile();
      return { filePath, content: await f.text() };
    }
    if (proj.memoryFiles.has(virtual.relPath)) {
      return { filePath, content: proj.memoryFiles.get(virtual.relPath)! };
    }
    throw new Error(`Archivo no encontrado en carpeta del navegador: ${virtual.relPath}`);
  }

  if (isDesktopRuntime()) {
    return await invoke<{ filePath: string; content: string }>('read_local_file', { filePath });
  }
  const res = await fetch('/api/fs/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filePath }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'No se pudo leer el archivo.');
  return data;
}

export async function writeLocalFile(filePath: string, content: string): Promise<{ savedAt: string; downloaded?: true }> {
  if (!CAN_SAVE) throw new Error('El guardado solo está disponible al ejecutar la app localmente.');
  const virtual = parseBrowserVirtualPath(filePath);
  if (virtual) {
    const proj = browserProjects.get(virtual.rootKey) ?? (await restoreBrowserProject(virtual.rootKey));
    if (!proj) throw new Error(EXPIRED_BROWSER_SESSION);
    const handle = proj.fileHandles.get(virtual.relPath);
    if (handle && 'createWritable' in handle) {
      const writable = await (
        handle as unknown as {
          createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
        }
      ).createWritable();
      await writable.write(content);
      await writable.close();
      return { savedAt: new Date().toISOString() };
    }
    proj.memoryFiles.set(virtual.relPath, content);
    await persistFiles(virtual.rootKey, proj.memoryFiles);
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = virtual.relPath.split('/').pop()!;
    a.click();
    URL.revokeObjectURL(url);
    return { savedAt: new Date().toISOString(), downloaded: true };
  }

  if (isDesktopRuntime()) {
    return await invoke<{ ok: boolean; filePath: string; savedAt: string }>('write_local_file', {
      filePath,
      content,
    });
  }
  const res = await fetch('/api/fs/write', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filePath, content }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar el archivo en disco.');
  return data;
}

export function subscribeDesktopMenu(handlers: {
  onOpenProject: () => void;
  onSaveFile: () => void;
}): () => void {
  if (!isDesktopRuntime()) return () => {};
  let disposed = false;
  const unlisteners: Array<() => void> = [];

  listen('menu:open-project', () => handlers.onOpenProject())
    .then((unlisten) => {
      if (disposed) unlisten();
      else unlisteners.push(unlisten);
    })
    .catch(() => {});

  listen('menu:save-file', () => handlers.onSaveFile())
    .then((unlisten) => {
      if (disposed) unlisten();
      else unlisteners.push(unlisten);
    })
    .catch(() => {});

  return () => {
    disposed = true;
    for (const fn of unlisteners) fn();
  };
}
