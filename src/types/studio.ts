export type FrameworkId = 'html' | 'react' | 'vue' | 'astro' | 'angular';

export type UiLibraryId = 'tailwind' | 'bootstrap' | 'mui' | 'bulma' | 'shadcn';

export type CanvasDragMode = 'layout' | 'motion';

export type CanvasThemeMode = 'dark' | 'light';

export type StudioStageMode = '2d' | '3d';

export type ExportEngineId =
  | 'component'
  | 'css-tailwind'
  | 'framer-motion'
  | 'gsap'
  | 'animejs'
  | 'react-spring'
  | 'threejs-ts'
  | 'threejs-tsx'
  | 'rive'
  | 'lottie';

export type EasingName =
  | 'linear'
  | 'ease'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'spring-pop'
  | 'custom';

export interface CubicBezier {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CanvasNode {
  id: string;
  tag: string;
  name: string;
  classes: string;
  text: string;
  attrs: Record<string, string>;
  inlineStyle: Record<string, string>;
  children: CanvasNode[];
  /** Raw directive line (@if, @include, @section…) represented as an inert node. */
  directive?: string;
}

export interface KeyframeValues {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
  /** Color de texto e iconos (currentColor). */
  color?: string;
  background?: string;
}

export interface Keyframe {
  id: string;
  time: number; // seconds
  values: KeyframeValues;
  easing: EasingName;
  bezier?: CubicBezier;
}

export interface AnimationTrack {
  nodeId: string;
  label: string;
  delay: number; // seconds
  keyframes: Keyframe[];
}

export interface RigBoneInfo {
  name: string;
  parentName: string | null;
}

export interface RigKeyframeValues {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number; // degrees
  rotY: number; // degrees
  rotZ: number; // degrees
  scale: number;
}

export interface RigKeyframe {
  id: string;
  time: number;
  values: RigKeyframeValues;
  easing: EasingName;
}

export interface RigTrack {
  targetName: string; // '__root__' or bone name
  isBone: boolean;
  keyframes: RigKeyframe[];
}

export interface ImportedModel3D {
  name: string;
  format: 'glb' | 'gltf' | 'fbx' | 'obj' | 'demo-rig';
  url?: string;
  bones: RigBoneInfo[];
  embeddedClips: string[];
}

export interface ProjectInfo {
  rootPath: string;
  projectName: string;
  detectedFramework: FrameworkId;
  detectedUiLib: UiLibraryId;
  signals: string[];
  files: string[];
  language?: 'ts' | 'js';
}

export interface FrameworkAdapter {
  id: FrameworkId;
  label: string;
  extension: string;
  badgeColor: string;
  classAttr: 'class' | 'className';
  createStarterTemplate: (uiLib: UiLibraryId) => string;
  extractMarkup: (fullCode: string) => {
    markup: string;
    wrapperBefore: string;
    wrapperAfter: string;
    bladeTokens: Record<string, string>;
  };
  injectMarkup: (
    markup: string,
    wrapperBefore: string,
    wrapperAfter: string,
    bladeTokens: Record<string, string>
  ) => string;
}

export interface UiLibrarySpec {
  id: UiLibraryId;
  label: string;
  status: 'active' | 'planned';
  description: string;
  previewCdnCss?: string;
  quickClasses: {
    padding: string[];
    background: string[];
    text: string[];
    radius: string[];
    shadow: string[];
    layout: string[];
    variants?: string[];
  };
  defaultButtonClasses: string;
  defaultCardClasses: string;
  defaultHeadingClasses: string;
  defaultBoxClasses: string;
  defaultInputClasses: string;
  defaultAlertClasses: string;
}
