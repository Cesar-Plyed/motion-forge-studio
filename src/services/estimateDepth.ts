/** Genera el mapa de profundidad en el navegador. El modelo se descarga solo al usarlo. */
export async function estimateDepth(imageUrl: string): Promise<string> {
  const { pipeline } = await import('@huggingface/transformers');
  const run = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small');
  const { depth } = (await run(imageUrl)) as unknown as { depth: { data: Uint8Array; width: number; height: number } };
  const canvas = document.createElement('canvas');
  canvas.width = depth.width;
  canvas.height = depth.height;
  const pixels = new ImageData(depth.width, depth.height);
  depth.data.forEach((v, i) => pixels.data.set([v, v, v, 255], i * 4));
  canvas.getContext('2d')!.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}
