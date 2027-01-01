export type Language = 'ts' | 'js';
export const LANGUAGE_NAME = { ts: 'TypeScript', js: 'JavaScript' };

/** Componentes escritos en .js (mayúscula inicial o dentro de una carpeta de vistas). */
export const isJsView = (path: string) =>
  !/\.(config|test|spec)\.js$/.test(path) &&
  /((^|\/)(components|pages|views|layouts|screens)\/.*|(^|\/)[A-Z][\w-]*)\.js$/.test(path);

export function detectLanguage(files: string[], packageJson?: string, hasTsconfig = false): Language {
  let usesTs = false;
  try {
    const pkg = JSON.parse(packageJson || '{}');
    usesTs = !!{ ...pkg.dependencies, ...pkg.devDependencies }.typescript;
  } catch { /* package.json inválido */ }
  return hasTsconfig || usesTs || files.some((f) => /\.tsx?$/.test(f)) ? 'ts' : 'js';
}

/** Quita los tipos de las plantillas de Three.js que genera el exportador. */
export const toJs = (code: string) =>
  code
    .replace(/^interface \w+ \{[\s\S]*?^\}\n+/gm, '')
    .replace(/: React\.FC<\w+>/g, '')
    .replace(/\): Promise<\{[^}]*\}>/g, ')')
    .replace(/: THREE\.\w+(\[\])?(?=\s*[,)={\n])/g, '');
