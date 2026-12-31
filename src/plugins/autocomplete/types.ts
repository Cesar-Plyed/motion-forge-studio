import type { FrameworkId, UiLibraryId } from '../../types/studio';

export interface AutocompleteContext {
  code: string;
  cursorOffset: number;
  lineTextBeforeCursor: string;
  currentWord: string;
  insideClassAttr: boolean;
  insideTagOpen: boolean;
  framework: FrameworkId;
  uiLib: UiLibraryId;
}

export type SuggestionKind = 'tag' | 'class' | 'directive' | 'snippet' | 'attr';

export interface AutocompleteSuggestion {
  label: string;
  insertText: string;
  detail: string;
  kind: SuggestionKind;
  pluginId: string;
  replaceLength: number;
}

export interface AutocompletePlugin {
  id: string;
  name: string;
  description: string;
  version: string;
  enabledByDefault: boolean;
  getSuggestions: (ctx: AutocompleteContext) => AutocompleteSuggestion[];
}
