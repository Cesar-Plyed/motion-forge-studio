import type { FrameworkId, UiLibraryId } from '../../types/studio';
import type {
  AutocompleteContext,
  AutocompletePlugin,
  AutocompleteSuggestion,
} from './types';
import { htmlJsxTagsPlugin } from './htmlJsxTagsPlugin';
import { uiClassesPlugin } from './uiClassesPlugin';
import { threeJsSnippetsPlugin } from './threeJsSnippetsPlugin';

export type { AutocompleteContext, AutocompletePlugin, AutocompleteSuggestion };

export const BUILTIN_AUTOCOMPLETE_PLUGINS: AutocompletePlugin[] = [
  htmlJsxTagsPlugin,
  uiClassesPlugin,
  threeJsSnippetsPlugin,
];

export function buildAutocompleteContext(
  code: string,
  cursorOffset: number,
  framework: FrameworkId,
  uiLib: UiLibraryId
): AutocompleteContext {
  const before = code.slice(0, cursorOffset);
  const lastNewline = before.lastIndexOf('\n');
  const lineTextBeforeCursor = before.slice(lastNewline + 1);

  const wordMatch = lineTextBeforeCursor.match(/([a-zA-Z0-9_:@-]+)$/);
  const currentWord = wordMatch ? wordMatch[1] : '';

  // Detect whether cursor is currently inside class="..." or className="..."
  const classAttrMatch = lineTextBeforeCursor.match(/\b(?:class|className)\s*=\s*["']([^"']*)$/);
  const insideClassAttr = Boolean(classAttrMatch);

  // Detect whether cursor is inside an open tag <div ...
  const lastLt = before.lastIndexOf('<');
  const lastGt = before.lastIndexOf('>');
  const insideTagOpen = lastLt > lastGt;

  return {
    code,
    cursorOffset,
    lineTextBeforeCursor,
    currentWord,
    insideClassAttr,
    insideTagOpen,
    framework,
    uiLib,
  };
}

export function collectPluginSuggestions(
  ctx: AutocompleteContext,
  enabledPluginIds: Set<string>
): AutocompleteSuggestion[] {
  const all: AutocompleteSuggestion[] = [];
  for (const plugin of BUILTIN_AUTOCOMPLETE_PLUGINS) {
    if (!enabledPluginIds.has(plugin.id)) continue;
    try {
      all.push(...plugin.getSuggestions(ctx));
    } catch {
      // Isolate plugin errors so one faulty plugin never breaks the editor
    }
  }
  return all.slice(0, 12);
}
