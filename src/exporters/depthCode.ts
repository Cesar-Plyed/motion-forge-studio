import runtime from '../runtime/depthParallax.js?raw';

export function depthCode(strength: number, mode: 'mouse' | 'scroll', lang: 'ts' | 'js'): string {
  const typed = lang === 'ts'
    ? runtime.replace(
        "{ image, depth, strength = 0.03, mode = 'mouse' }) {",
        "{ image, depth, strength = 0.03, mode = 'mouse' }: { image: string; depth: string; strength?: number; mode?: string }) {"
      ).replace('depthParallax(container,', 'depthParallax(container: HTMLElement,')
    : runtime;
  return `// ${lang === 'ts' ? '@ts-nocheck\n// ' : ''}Coloca las dos imágenes en public/images y llama:
// const stop = depthParallax(document.querySelector('#foto'), { image: '/images/foto.jpg', depth: '/images/foto-depth.png', strength: ${strength}, mode: '${mode}' });
// En React llámalo dentro de useEffect y devuelve stop.

${typed}`;
}
