import type { CanvasNode } from '../types/studio';

const isModel = (n: CanvasNode) => Boolean(n.attrs['data-model3d']);
const firstModel = (n: CanvasNode): CanvasNode | null => {
  if (isModel(n)) return n;
  for (const child of n.children) {
    const found = firstModel(child);
    if (found) return found;
  }
  return null;
};

export interface MotionPair {
  container: CanvasNode;
  model: CanvasNode;
}

/** Un contenedor con un modelo 3D dentro (o el modelo mismo) se anima como pareja. */
export function motionPair(nodes: CanvasNode[], id: string | null | undefined): MotionPair | null {
  const walk = (list: CanvasNode[], parent: CanvasNode | null): MotionPair | null => {
    for (const node of list) {
      if (node.id === id) {
        const model = firstModel(node);
        if (!model) return null;
        return { container: model === node ? parent ?? node : node, model };
      }
      const found = walk(node.children, node);
      if (found) return found;
    }
    return null;
  };
  return id ? walk(nodes, null) : null;
}
