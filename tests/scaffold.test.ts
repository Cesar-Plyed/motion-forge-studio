import { describe, expect, it } from 'vitest';
import { scaffold, TEMPLATES, TemplateId } from '../src/services/scaffold';
import { withSlot } from '../src/components/LayoutFrame';

describe('crear proyecto', () => {
  it('genera package.json válido y un layout detectable', () => {
    for (const t of Object.keys(TEMPLATES) as TemplateId[]) {
      const files = scaffold(t, 'demo');
      expect(JSON.parse(files['package.json']).name).toBe('demo');
      const layout = Object.keys(files).find((f) => f.includes('layouts/') || f.endsWith('app.component.html'));
      if (layout) expect(withSlot(files[layout])).toContain('data-mf-slot');
    }
  });
});
