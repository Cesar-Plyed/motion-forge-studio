import { createContext } from 'react';
import type { CanvasNode } from '../types/studio';
import type { ScrollEffect } from '../engine/scrollApply';

export const ScrollContext = createContext<{
  nodes: CanvasNode[];
  effects: ScrollEffect[];
  /** Devuelve false si el archivo no permite insertar el efecto. */
  apply: (effect: ScrollEffect) => boolean;
}>({ nodes: [], effects: [], apply: () => false });
