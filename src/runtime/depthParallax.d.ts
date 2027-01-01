export function depthParallax(
  container: HTMLElement,
  options: { image: string; depth: string; strength?: number; mode?: 'mouse' | 'scroll' }
): () => void;
