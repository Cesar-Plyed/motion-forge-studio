import { createContext } from 'react';
import type { RigTrack } from '../types/studio';

/** Animación 3D que el lienzo aplica al modelo. `target` es su ruta; null = cualquier modelo. */
export const Rig3DContext = createContext<{ rigTracks: RigTrack[]; time: number; target: string | null }>({
  rigTracks: [], time: 0, target: null,
});
