/** Crea archivos dentro del proyecto cargado: carpeta del navegador, app de escritorio o servidor local. */
import { invoke } from '@tauri-apps/api/core';
import type { ProjectInfo } from '../types/studio';
import { browserDirectory, isDesktopRuntime, readLocalFile, registerHandle, writeLocalFile } from './localFs';

export type Files = Record<string, string | Uint8Array>;
const NO_FOLDER = 'Para crear archivos abre la carpeta con «Explorar» en Chrome o Edge, o usa la app de escritorio.';
const full = (root: string, rel: string) => {
  const sep = root.includes('\\') ? '\\' : '/';
  return `${root}${sep}${rel.split('/').join(sep)}`;
};

async function handleFor(root: any, rel: string, create: boolean) {
  const parts = rel.split('/');
  const name = parts.pop()!;
  for (const part of parts) root = await root.getDirectoryHandle(part, { create });
  return root.getFileHandle(name, { create });
}

export async function writeProjectFiles(project: ProjectInfo, files: Files, overwrite = false) {
  const browser = project.rootPath.startsWith('browser://');
  const dir = browser ? await browserDirectory(project.rootPath) : null;
  if (browser && !dir) throw new Error(NO_FOLDER);
  for (const rel of Object.keys(files)) {
    // Ningún segmento puede empezar con punto: así no hay forma de salir del proyecto.
    if (!/^[\w@-][\w@.-]*(\/[\w@-][\w@.-]*)*$/.test(rel)) throw new Error(`Ruta no válida: ${rel}`);
    if (overwrite) continue;
    const found = await (dir ? handleFor(dir, rel, false) : readLocalFile(full(project.rootPath, rel))).then(() => true, () => false);
    if (found) throw new Error(`Ya existe ${rel}; no se sobrescribió nada.`);
  }
  for (const [rel, data] of Object.entries(files)) {
    const path = full(project.rootPath, rel);
    if (dir) {
      const handle = await handleFor(dir, rel, true);
      const out = await handle.createWritable();
      await out.write(data);
      await out.close();
      registerHandle(project.rootPath, rel, handle);
    } else if (typeof data === 'string') {
      await writeLocalFile(path, data);
    } else if (isDesktopRuntime()) {
      await invoke('write_local_bytes', { filePath: path, bytes: Array.from(data) });
    } else {
      let bin = '';
      for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
      const res = await fetch('/api/fs/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: path, content: btoa(bin), encoding: 'base64' }),
      });
      if (!res.ok) throw new Error(`No se pudo escribir ${rel}`);
    }
  }
}

export function angularComponent(input: string): Record<string, string> {
  const parts = input.trim().replace(/^\/+|\/+$/g, '').split('/');
  const name = parts.pop()!.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error('Usa un nombre como «mi-tarjeta».');
  const base = `${parts.length ? parts.join('/') : 'src/app'}/${name}/${name}.component`;
  const cls = name.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return {
    [`${base}.html`]: `<section>\n  <h2>${name}</h2>\n</section>\n`,
    [`${base}.ts`]: `import { Component } from '@angular/core';

@Component({
  selector: 'app-${name}',
  standalone: true,
  templateUrl: './${name}.component.html',
  styleUrls: ['./${name}.component.css'],
})
export class ${cls}Component {}
`,
    [`${base}.css`]: ':host {\n  display: block;\n}\n',
  };
}
