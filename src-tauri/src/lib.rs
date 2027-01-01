use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::Emitter;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectInfo {
    root_path: String,
    project_name: String,
    detected_framework: String,
    detected_ui_lib: String,
    signals: Vec<String>,
    files: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ReadFileResult {
    file_path: String,
    content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WriteFileResult {
    ok: bool,
    file_path: String,
    saved_at: String,
}

const VIEW_EXTENSIONS: &[&str] = &[
    ".tsx",
    ".jsx",
    ".vue",
    ".astro",
    ".component.html",
    ".html",
];

fn ignored_dirs() -> HashSet<&'static str> {
    HashSet::from([
        "node_modules",
        ".git",
        "dist",
        "build",
        "release",
        ".next",
        ".nuxt",
        "vendor",
        ".angular",
        "target",
        "storage",
        "src-tauri",
    ])
}

fn scan_view_files(
    root: &Path,
    dir: &Path,
    ignored: &HashSet<&str>,
    out: &mut Vec<String>,
    max_files: usize,
) {
    if out.len() >= max_files {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        if out.len() >= max_files {
            break;
        }
        let path = entry.path();
        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        if path.is_dir() {
            if !ignored.contains(name_str.as_ref()) && !name_str.starts_with('.') {
                scan_view_files(root, &path, ignored, out, max_files);
            }
        } else if path.is_file() {
            let lower = name_str.to_lowercase();
            if VIEW_EXTENSIONS.iter().any(|ext| lower.ends_with(ext)) {
                if let Ok(rel) = path.strip_prefix(root) {
                    out.push(rel.to_string_lossy().replace('\\', "/"));
                }
            }
        }
    }
}

fn has_dep(pkg: Option<&Value>, key: &str) -> bool {
    let Some(v) = pkg else { return false };
    v.get("dependencies")
        .and_then(|d| d.get(key))
        .is_some()
        || v.get("devDependencies")
            .and_then(|d| d.get(key))
            .is_some()
}

fn has_dep_prefix(pkg: Option<&Value>, prefix: &str) -> bool {
    let Some(v) = pkg else { return false };
    for section in ["dependencies", "devDependencies"] {
        if let Some(obj) = v.get(section).and_then(|d| d.as_object()) {
            if obj.keys().any(|k| k.starts_with(prefix)) {
                return true;
            }
        }
    }
    false
}

fn detect_project_sync(dir_path: String) -> Result<ProjectInfo, String> {
    let root = PathBuf::from(&dir_path);
    let canonical = fs::canonicalize(&root).unwrap_or(root);
    if !canonical.is_dir() {
        return Err("La ruta indicada no es una carpeta válida.".into());
    }

    let exists = |name: &str| canonical.join(name).exists();

    let pkg: Option<Value> = if exists("package.json") {
        fs::read_to_string(canonical.join("package.json"))
            .ok()
            .and_then(|raw| serde_json::from_str(&raw).ok())
    } else {
        None
    };

    let mut detected_framework = String::from("html");
    let mut detected_ui_lib = String::from("tailwind");
    let mut signals: Vec<String> = Vec::new();

    if detected_framework == "html" {
        if has_dep(pkg.as_ref(), "astro")
            || exists("astro.config.mjs")
            || exists("astro.config.ts")
        {
            detected_framework = String::from("astro");
            signals.push("Astro detectado en package.json / astro.config".into());
        } else if has_dep(pkg.as_ref(), "@angular/core") || exists("angular.json") {
            detected_framework = String::from("angular");
            signals.push("Angular detectado (@angular/core / angular.json)".into());
        } else if has_dep(pkg.as_ref(), "vue") || has_dep(pkg.as_ref(), "nuxt") {
            detected_framework = String::from("vue");
            signals.push("Vue detectado en package.json".into());
        } else if has_dep(pkg.as_ref(), "react") || has_dep(pkg.as_ref(), "next") {
            detected_framework = String::from("react");
            signals.push("React detectado en package.json".into());
        }
    }

    let has_components_json = exists("components.json");
    let has_radix = has_dep_prefix(pkg.as_ref(), "@radix-ui/");
    let has_cva_or_tw_merge = has_dep(pkg.as_ref(), "class-variance-authority")
        || has_dep(pkg.as_ref(), "tailwind-merge");

    if has_components_json || (has_radix && has_cva_or_tw_merge) {
        detected_ui_lib = String::from("shadcn");
        signals.push(if has_components_json {
            "shadcn/ui detectado (components.json)".into()
        } else {
            "shadcn/ui detectado (@radix-ui + class-variance-authority/tailwind-merge)".into()
        });
    } else if has_dep(pkg.as_ref(), "bulma") || has_dep(pkg.as_ref(), "buefy") {
        detected_ui_lib = String::from("bulma");
        signals.push("Bulma CSS detectado en package.json".into());
    } else if has_dep(pkg.as_ref(), "@mui/material") {
        detected_ui_lib = String::from("mui");
        signals.push("Material-UI (@mui/material) detectado".into());
    } else if has_dep(pkg.as_ref(), "bootstrap") {
        detected_ui_lib = String::from("bootstrap");
        signals.push("Bootstrap 5+ detectado en package.json".into());
    } else if has_dep(pkg.as_ref(), "tailwindcss")
        || exists("tailwind.config.js")
        || exists("tailwind.config.ts")
    {
        detected_ui_lib = String::from("tailwind");
        signals.push("Tailwind CSS detectado".into());
    }

    let ignored = ignored_dirs();
    let mut files = Vec::new();
    scan_view_files(&canonical, &canonical, &ignored, &mut files, 2000);
    files.sort();

    if signals.is_empty() {
        signals.push("No se detectó framework específico; se sugiere HTML puro.".into());
    }

    let project_name = canonical
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "proyecto".into());

    let root_path = canonical
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .to_string();

    Ok(ProjectInfo {
        root_path,
        project_name,
        detected_framework,
        detected_ui_lib,
        signals,
        files,
    })
}

#[tauri::command]
async fn detect_project(dir_path: String) -> Result<ProjectInfo, String> {
    tauri::async_runtime::spawn_blocking(move || detect_project_sync(dir_path))
        .await
        .map_err(|e| format!("Error interno al analizar proyecto: {e}"))?
}

#[tauri::command]
async fn read_local_file(file_path: String) -> Result<ReadFileResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = PathBuf::from(&file_path);
        let content = fs::read_to_string(&path)
            .map_err(|e| format!("No se pudo leer el archivo ({file_path}): {e}"))?;
        Ok(ReadFileResult { file_path, content })
    })
    .await
    .map_err(|e| format!("Error interno al leer archivo: {e}"))?
}

#[tauri::command]
async fn write_local_bytes(file_path: String, bytes: Vec<u8>) -> Result<(), String> {
    let path = PathBuf::from(&file_path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&path, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
async fn write_local_file(file_path: String, content: String) -> Result<WriteFileResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = PathBuf::from(&file_path);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("No se pudo crear carpeta destino: {e}"))?;
        }
        fs::write(&path, content)
            .map_err(|e| format!("No se pudo guardar el archivo ({file_path}): {e}"))?;
        let epoch = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        Ok(WriteFileResult {
            ok: true,
            file_path,
            saved_at: epoch.to_string(),
        })
    })
    .await
    .map_err(|e| format!("Error interno al guardar archivo: {e}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let open_project = MenuItemBuilder::with_id("open_project", "Abrir carpeta de proyecto...")
                .accelerator("CmdOrCtrl+O")
                .build(app)?;
            let save_file = MenuItemBuilder::with_id("save_file", "Guardar archivo")
                .accelerator("CmdOrCtrl+S")
                .build(app)?;

            let file_menu = SubmenuBuilder::new(app, "Archivo")
                .item(&open_project)
                .item(&save_file)
                .separator()
                .quit()
                .build()?;

            let edit_menu = SubmenuBuilder::new(app, "Edición")
                .undo()
                .redo()
                .separator()
                .cut()
                .copy()
                .paste()
                .select_all()
                .build()?;

            let menu = MenuBuilder::new(app)
                .items(&[&file_menu, &edit_menu])
                .build()?;

            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| match event.id().as_ref() {
                "open_project" => {
                    let _ = app_handle.emit("menu:open-project", ());
                }
                "save_file" => {
                    let _ = app_handle.emit("menu:save-file", ());
                }
                _ => {}
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            detect_project,
            read_local_file,
            write_local_file,
            write_local_bytes
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar MotionForge Studio (Tauri)");
}
