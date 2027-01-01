import type { AnimationTrack, CanvasNode, UiLibraryId } from '../types/studio';
import { UI_LIBRARIES } from '../adapters/uiLibraries';

export function createDefaultTracks(): AnimationTrack[] {
  return [
    {
      nodeId: 'node-hero-card',
      label: '<section> Hero Card',
      delay: 0,
      keyframes: [
        {
          id: 'kf-card-0',
          time: 0,
          easing: 'ease-out',
          values: { x: 0, y: 24, scale: 0.96, rotate: 0, opacity: 0.2 },
        },
        {
          id: 'kf-card-1',
          time: 0.8,
          easing: 'spring-pop',
          values: { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 },
        },
      ],
    },
    {
      nodeId: 'node-box',
      label: '<div> Caja Animable',
      delay: 0.2,
      keyframes: [
        {
          id: 'kf-box-0',
          time: 0,
          easing: 'ease-in-out',
          values: { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 },
        },
        {
          id: 'kf-box-1',
          time: 1.0,
          easing: 'spring-pop',
          values: { x: 32, y: -12, scale: 1.12, rotate: 8, opacity: 1 },
        },
        {
          id: 'kf-box-2',
          time: 2.0,
          easing: 'ease-out',
          values: { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 },
        },
      ],
    },
  ];
}

export type PaletteItemType =
  | 'container'
  | 'heading'
  | 'text'
  | 'button'
  | 'card'
  | 'badge'
  | 'input'
  | 'alert';

export function createPaletteNode(type: PaletteItemType, uiLib: UiLibraryId): CanvasNode {
  const lib = UI_LIBRARIES[uiLib];
  const uid = `node-${type}-${Math.random().toString(36).slice(2, 6)}`;

  const paragraphClass =
    uiLib === 'tailwind'
      ? 'text-slate-300 text-sm'
      : uiLib === 'bootstrap'
      ? 'text-light small'
      : uiLib === 'bulma'
      ? 'subtitle is-6 mb-0'
      : uiLib === 'shadcn'
      ? 'text-sm text-muted-foreground'
      : 'mui-body1 mui-text-muted';

  const badgeClass =
    uiLib === 'tailwind'
      ? 'px-3 py-1 bg-indigo-500/20 text-indigo-300 text-xs font-semibold rounded-full inline-block'
      : uiLib === 'bootstrap'
      ? 'badge rounded-pill text-bg-primary'
      : uiLib === 'bulma'
      ? 'tag is-primary is-rounded'
      : uiLib === 'shadcn'
      ? 'sh-badge w-fit'
      : 'mui-px-3 mui-py-2 mui-bg-primary mui-rounded-pill mui-text-white';

  switch (type) {
    case 'button':
      return {
        id: uid,
        tag: 'button',
        name: '<button> Nuevo Botón',
        classes: lib.defaultButtonClasses,
        text: 'Nuevo Botón',
        attrs: {},
        inlineStyle: {},
        children: [],
      };
    case 'heading':
      return {
        id: uid,
        tag: 'h3',
        name: '<h3> Título',
        classes: lib.defaultHeadingClasses,
        text: 'Nuevo Encabezado',
        attrs: {},
        inlineStyle: {},
        children: [],
      };
    case 'text':
      return {
        id: uid,
        tag: 'p',
        name: '<p> Párrafo',
        classes: paragraphClass,
        text: 'Haz doble clic para editar este texto directamente en el lienzo.',
        attrs: {},
        inlineStyle: {},
        children: [],
      };
    case 'badge':
      return {
        id: uid,
        tag: 'span',
        name: '<span> Etiqueta',
        classes: badgeClass,
        text: 'Nuevo',
        attrs: {},
        inlineStyle: {},
        children: [],
      };
    case 'input':
      return {
        id: uid,
        tag: 'input',
        name: '<input> Campo',
        classes: lib.defaultInputClasses,
        text: '',
        attrs: { type: 'text', placeholder: 'Escribe aquí...' },
        inlineStyle: {},
        children: [],
      };
    case 'alert':
      return {
        id: uid,
        tag: 'div',
        name: '<div> Alerta',
        classes: lib.defaultAlertClasses,
        text: 'Aviso importante adaptado a tu librería UI activa.',
        attrs: { role: 'alert' },
        inlineStyle: {},
        children: [],
      };
    case 'card':
      return {
        id: uid,
        tag: 'div',
        name: '<div> Tarjeta',
        classes: lib.defaultCardClasses,
        text: '',
        attrs: {},
        inlineStyle: {},
        children: [
          {
            id: `${uid}-title`,
            tag: 'h4',
            name: '<h4> Subtítulo',
            classes: lib.defaultHeadingClasses,
            text: 'Tarjeta Modular',
            attrs: {},
            inlineStyle: {},
            children: [],
          },
          {
            id: `${uid}-p`,
            tag: 'p',
            name: '<p> Detalle',
            classes: paragraphClass,
            text: 'Arrastra o redimensiona esta tarjeta libremente.',
            attrs: {},
            inlineStyle: {},
            children: [],
          },
        ],
      };
    case 'container':
    default:
      return {
        id: uid,
        tag: 'div',
        name: '<div> Contenedor',
        classes: lib.defaultBoxClasses,
        text: 'Contenedor',
        attrs: {},
        inlineStyle: {},
        children: [],
      };
  }
}
