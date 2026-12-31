import type { FrameworkId } from '../types/studio';

const VIEW: Record<FrameworkId, RegExp> = {
  react: /\.(tsx|jsx|js)$/i, vue: /\.vue$/i, astro: /\.astro$/i, angular: /\.component\.html$/i, html: /\.html?$/i,
};

/** La vista que se abre al importar: una página antes que el layout, el arranque o index.html. */
export function pickInitialFile(files: string[], fw: FrameworkId): string | null {
  const score = (f: string) =>
    (VIEW[fw].test(f) ? 0 : 100) +
    (/(^|\/)(layouts?|partials?)\/|(^|\/)app\.component\./i.test(f) ? 10 : 0) +
    (/(^|\/)(main|index)\.(tsx|jsx|js)$/i.test(f) && !/(pages|views|app)\//i.test(f) ? 20 : 0) +
    (/(^|\/)(views|pages)\//i.test(f) ? 0 : /(^|\/)App\./.test(f) ? 1 : 2);
  return [...files].sort((a, b) => score(a) - score(b) || a.localeCompare(b))[0] ?? null;
}
