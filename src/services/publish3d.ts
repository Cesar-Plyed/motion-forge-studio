/** Copia al proyecto lo que la página final necesita para mostrar sus modelos 3D. */
import type { ProjectInfo } from '../types/studio';
import { loadModel } from './models';
import { readLocalFile } from './localFs';
import { writeProjectFiles, type Files } from './projectFiles';

/** Devuelve un aviso para el usuario, o null si no hay nada que hacer a mano. */
export async function publishModels(project: ProjectInfo | null, paths: string[], typed: boolean): Promise<string | null> {
  if (!paths.length) return null;
  const names = paths.map((p) => `public${p}`).join(', ');
  if (!project) return `Para ver el 3D copia tu modelo en ${names} e instala three.`;
  try {
    const files: Files = {};
    const missing: string[] = [];
    for (const path of new Set(paths)) {
      const source = await loadModel(path);
      if (source === path) missing.push(`public${path}`);
      else files[`public${path}`] = new Uint8Array(await (await fetch(source)).arrayBuffer());
    }
    const sep = project.rootPath.includes('\\') ? '\\' : '/';
    const pkg = JSON.parse((await readLocalFile(`${project.rootPath}${sep}package.json`)).content);
    const install = !pkg.dependencies?.three;
    if (install) {
      pkg.dependencies = { ...pkg.dependencies, three: '^0.170.0' };
      if (typed) pkg.devDependencies = { ...pkg.devDependencies, '@types/three': '^0.170.0' };
      files['package.json'] = `${JSON.stringify(pkg, null, 2)}\n`;
    }
    await writeProjectFiles(project, files, true);
    const notes = [
      install && 'Agregué «three» a package.json: ejecuta npm install y reinicia tu app.',
      missing.length && `No tengo el archivo del modelo; impórtalo de nuevo o cópialo en ${missing.join(', ')}.`,
    ].filter(Boolean);
    return notes.length ? notes.join('\n') : null;
  } catch (err) {
    return `Guardé el código, pero no pude copiar el 3D (${err instanceof Error ? err.message : 'error'}). Copia el modelo en ${names} e instala three.`;
  }
}
