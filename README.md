# Motion Forge Studio

[![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-yellow.svg)](./LICENSE)

**Motion Forge Studio** es un entorno de desarrollo visual y editor de animaciones interactivas (2D, 3D y efectos de scroll) diseñado para crear, previsualizar y exportar componentes web modernos. Combina un lienzo visual, una línea de tiempo avanzada, un visor 3D con soporte para paralaje de profundidad (*depth parallax*), un editor de código con autocompletado inteligente y un servidor **MCP (Model Context Protocol)** integrado.

Está construido con **React, TypeScript, Vite y Tailwind CSS**, con soporte para ejecutarse tanto en el navegador como en aplicación de escritorio nativa mediante **Tauri**.

---

## Características Principales

* **Lienzo Visual y Previsualización Real:** Edición directa en canvas (`VisualCanvas`), marcos de diseño (`LayoutFrame`, `BrowserFrame`) y previsualización en tiempo real (`RealPreview`).
* **Línea de Tiempo y Motor de Animación:** Control de *keyframes*, *presets* de animación, efectos vinculados al scroll (`ScrollEffectModal`) y generación de código CSS/JS en vivo.
* **Visor 3D y Profundidad (Depth Parallax):** Integración de modelos 3D (`Viewport3D`, `Model3DView`), estimación de profundidad (`estimateDepth`) y runtime ligero para efectos de paralaje 3D (`depthParallax.js`).
* **Editor de Código con Plugins de Autocompletado:** Editor integrado (`CodeEditorPanel`) con soporte extensible para etiquetas HTML/JSX, clases de librerías UI y *snippets* de Three.js.
* **Exportación Multi-formato:** Exporta animaciones, efectos de *scroll bounce*, código de profundidad y componentes completos adaptados a distintos frameworks y librerías UI.
* **Detección y Scaffolding de Proyectos:** Escaneo automático de proyectos locales (`ProjectDetectModal`), creación de nuevos proyectos (`CreateProjectModal`) y acceso al sistema de archivos local (`localFs`, `fsEngine`).
* **Integración con MCP Server:** Servidor Model Context Protocol (`mcp-server/index.mjs`) listo para conectar el estudio con agentes y herramientas de IA.
* **Aplicación de Escritorio (Tauri):** Empaquetado nativo multiplataforma mediante Rust y Tauri (`src-tauri/`).

---

## Arquitectura y Estructura del Proyecto

```text
motion-forge-studio/
├── mcp-server/               # Servidor Model Context Protocol (MCP)
│   └── index.mjs
├── scripts/                  # Motor de sistema de archivos auxiliar
│   └── fsEngine.mjs
├── src/
│   ├── adapters/             # Adaptadores para frameworks y librerías UI
│   │   ├── frameworks.ts
│   │   └── uiLibraries.ts
│   ├── components/           # Interfaz de usuario del estudio
│   │   ├── VisualCanvas.tsx      # Lienzo principal de edición visual
│   │   ├── Viewport3D.tsx        # Visor 3D interactivo
│   │   ├── TimelinePanel.tsx     # Panel de línea de tiempo
│   │   ├── CodeEditorPanel.tsx   # Editor de código integrado
│   │   ├── InspectorPanel.tsx    # Inspector de propiedades
│   │   ├── LeftSidebar.tsx       # Árbol de nodos y herramientas
│   │   ├── TopBar.tsx            # Barra superior y controles
│   │   ├── ExportModal.tsx       # Modal de exportación de código
│   │   ├── DepthModal.tsx        # Configuración de mapas de profundidad
│   │   ├── ScrollEffectModal.tsx # Configuración de efectos de scroll
│   │   ├── McpInfoModal.tsx      # Información y conexión del servidor MCP
│   │   └── StartScreen.tsx       # Pantalla de inicio y gestión de proyectos
│   ├── engine/               # Motor central de animación, DOM y estilos
│   │   ├── animator.ts
│   │   ├── domParser.ts
│   │   ├── jsxStyle.ts
│   │   ├── moveNode.ts
│   │   ├── presets.ts
│   │   ├── scrollApply.ts
│   │   └── transformUtils.ts
│   ├── exporters/            # Generadores de código exportable
│   │   ├── animationExporters.ts
│   │   ├── componentExporter.ts
│   │   ├── depthCode.ts
│   │   ├── parseAnimationCss.ts
│   │   └── scrollBounce.ts
│   ├── plugins/
│   │   └── autocomplete/     # Plugins de autocompletado (HTML/JSX, UI, Three.js)
│   ├── runtime/              # Scripts de ejecución para proyectos exportados
│   │   └── depthParallax.js
│   ├── services/             # Servicios de FS, scaffolding, idiomas y atajos
│   └── types/                # Definiciones de tipos TypeScript (`studio.ts`)
├── src-tauri/                # Backend en Rust y configuración de Tauri
├── tests/                    # Suite de pruebas unitarias y de integración (Vitest)
├── package.json
├── tailwind.config.js
├── vite.config.ts
└── vitest.config.ts
```

---

## Requisitos Previos

* **Node.js** (v18 o superior)
* **pnpm** (recomendado, el proyecto incluye `pnpm-lock.yaml` y `pnpm-workspace.yaml`) o **npm**
* **Rust & Cargo** *(solo necesario si deseas compilar la versión de escritorio con Tauri)*

---

## Instalación y Uso

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/tu-usuario/motion-forge-studio.git
   cd motion-forge-studio
   ```

2. **Instalar dependencias:**
   ```bash
   pnpm install
   # o con npm:
   npm install
   ```

3. **Iniciar en modo desarrollo (Web):**
   ```bash
   pnpm dev
   ```

4. **Iniciar aplicación de escritorio (Tauri):**
   ```bash
   pnpm tauri dev
   ```

5. **Ejecutar el servidor MCP:**
   ```bash
   node mcp-server/index.mjs
   ```

---

## Pruebas (Testing)

El proyecto cuenta con una suite de pruebas automatizadas con **Vitest** que cubre el motor de animaciones, manipulación del DOM, estilos JSX, *roundtrip*, efectos de scroll, *scaffolding* y exportadores:

```bash
pnpm test
```

---

## Compilación para Producción

* **Build Web:**
  ```bash
  pnpm build
  ```
* **Build Escritorio (Tauri):**
  ```bash
  pnpm tauri build
  ```

---

## Contribuciones

Las contribuciones son bienvenidas. Si deseas mejorar **Motion Forge Studio**:

1. Haz un *fork* del repositorio.
2. Crea una rama para tu funcionalidad (`git checkout -b feature/nueva-funcionalidad`).
3. Realiza tus cambios y asegúrate de que las pruebas pasen (`pnpm test`).
4. Haz *commit* de tus cambios (`git commit -m 'Agrega nueva funcionalidad'`).
5. Sube la rama (`git push origin feature/nueva-funcionalidad`) y abre un *Pull Request*.

---
