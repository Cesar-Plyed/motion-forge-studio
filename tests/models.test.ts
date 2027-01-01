import { describe, expect, it } from 'vitest';
import { MODEL_EXT, modelPath } from '../src/services/models';

describe('modelos 3D', () => {
  it('guarda una ruta estable y filtra formatos', () => {
    expect(modelPath('mi robot.glb')).toBe('/models/mi-robot.glb');
    expect(MODEL_EXT.test('a.GLB')).toBe(true);
    expect(MODEL_EXT.test('a.png')).toBe(false);
  });
});
