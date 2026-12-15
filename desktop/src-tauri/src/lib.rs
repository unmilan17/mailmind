//! MailMind desktop widget: a small frameless window plus a tray icon.
//!
//! The page (desktop/src) shows the data; this file handles the window:
//! pinning on top or behind other windows, see-through, start with Windows,
//! the tray menu, and the full phone app in its own window.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::NewWindowResponse,
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_window_state::{StateFlags, WindowExt};

/// The phone app (GitHub Pages). "Open full summary" shows it in its own window.
const FULL_APP_URL: &str = "https://unmilan17.github.io/mailmind/";
const FULL_APP_HOST: &str = "unmilan17.github.io";
const FULL_APP_PATH: &str = "/mailmind/";

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Pin {
    #[default]
    None,
    /// Always on top of other windows.
    Top,
    /// Always behind other windows, like a desktop gadget.
    Desktop,
}

/// Window preferences, saved in %APPDATA%\com.mailmind.widget\widget.json.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Prefs {
    pin: Pin,
    see_through: bool,
    /// "Start with Windows" is switched on once, at first run; after that it's the user's choice.
    autostart_offered: bool,
}

struct TrayItems {
    top: CheckMenuItem<Wry>,
    desktop: CheckMenuItem<Wry>,
    see: CheckMenuItem<Wry>,
    start: CheckMenuItem<Wry>,
}

struct AppState {
    prefs: Mutex<Prefs>,
    file: PathBuf,
    tray: Mutex<Option<TrayItems>>,
}

fn load_prefs(file: &PathBuf) -> Prefs {
    fs::read_to_string(file)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_prefs(file: &PathBuf, prefs: &Prefs) {
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Ok(json) = serde_json::to_string_pretty(prefs) {
        let _ = fs::write(file, json);
    }
}

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

fn show_main(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn toggle_main(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        if w.is_visible().unwrap_or(false) {
            let _ = w.hide();
        } else {
            show_main(app);
        }
    }
}

/// Applies the preferences to the window and tray, and tells the page.
fn apply(app: &AppHandle, prefs: &Prefs) {
    if let Some(w) = main_window(app) {
        let _ = w.set_always_on_top(prefs.pin == Pin::Top);
        let _ = w.set_always_on_bottom(prefs.pin == Pin::Desktop);
    }
    let state = app.state::<AppState>();
    if let Some(items) = state.tray.lock().unwrap().as_ref() {
        let _ = items.top.set_checked(prefs.pin == Pin::Top);
        let _ = items.desktop.set_checked(prefs.pin == Pin::Desktop);
        let _ = items.see.set_checked(prefs.see_through);
    }
    let _ = app.emit("prefs", prefs.clone());
}

fn update(app: &AppHandle, change: impl FnOnce(&mut Prefs)) -> Prefs {
    let state = app.state::<AppState>();
    let prefs = {
        let mut p = state.prefs.lock().unwrap();
        change(&mut p);
        save_prefs(&state.file, &p);
        p.clone()
    };
    apply(app, &prefs);
    prefs
}

fn toggle_autostart(app: &AppHandle) {
    let launcher = app.autolaunch();
    let was_on = launcher.is_enabled().unwrap_or(false);
    let _ = if was_on { launcher.disable() } else { launcher.enable() };
    let now_on = launcher.is_enabled().unwrap_or(!was_on);
    if let Some(items) = app.state::<AppState>().tray.lock().unwrap().as_ref() {
        let _ = items.start.set_checked(now_on);
    }
}

// ------------------------------------------------------------------ commands

#[tauri::command]
fn get_prefs(state: tauri::State<'_, AppState>) -> Prefs {
    state.prefs.lock().unwrap().clone()
}

#[tauri::command]
fn set_pin(app: AppHandle, pin: Pin) -> Prefs {
    update(&app, |p| p.pin = pin)
}

/// Opens (or focuses) the full phone app in its own window.
/// `setup` is the "connect=…" setup link, sent only the first time.
/// Async: creating a window from a synchronous command can deadlock on Windows.
#[tauri::command]
async fn open_full_app(app: AppHandle, setup: Option<String>) -> Result<(), String> {
    let fragment = match setup {
        Some(s) => {
            let ok = s.starts_with("connect=")
                && s["connect=".len()..]
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
            if !ok {
                return Err("That setup link isn't valid.".into());
            }
            s
        }
        None => "/today".into(),
    };
    if let Some(w) = app.get_webview_window("full") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let url = tauri::Url::parse(&format!("{FULL_APP_URL}#{fragment}")).map_err(|e| e.to_string())?;
    let opener = app.clone();
    WebviewWindowBuilder::new(&app, "full", WebviewUrl::External(url))
        .title("MailMind")
        .inner_size(430.0, 820.0)
        .min_inner_size(360.0, 480.0)
        // Stay on the phone app; never wander to other sites inside this window.
        .on_navigation(|u| u.scheme() == "https" && u.host_str() == Some(FULL_APP_HOST) && u.path().starts_with(FULL_APP_PATH))
        // "Open in Gmail", "Join meeting" and so on open in the normal browser.
        .on_new_window(move |u, _features| {
            if u.scheme() == "https" {
                let _ = opener.opener().open_url(u.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------------------------------------------------------------------- tray

fn build_tray(app: &AppHandle, prefs: &Prefs) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show widget", true, None::<&str>)?;
    let refresh = MenuItem::with_id(app, "refresh", "Refresh now", true, None::<&str>)?;
    let top = CheckMenuItem::with_id(app, "top", "Always on top", true, prefs.pin == Pin::Top, None::<&str>)?;
    let desktop = CheckMenuItem::with_id(app, "desktop", "Keep on desktop (behind windows)", true, prefs.pin == Pin::Desktop, None::<&str>)?;
    let see = CheckMenuItem::with_id(app, "see", "See-through", true, prefs.see_through, None::<&str>)?;
    let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);
    let start = CheckMenuItem::with_id(app, "start", "Start with Windows", true, autostart_on, None::<&str>)?;
    let disconnect = MenuItem::with_id(app, "disconnect", "Disconnect this PC", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit MailMind", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&show, &refresh, &sep1, &top, &desktop, &see, &start, &sep2, &disconnect, &quit])?;

    let icon = app.default_window_icon().cloned().expect("the app has an icon");
    TrayIconBuilder::with_id("tray")
        .icon(icon)
        .tooltip("MailMind")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main(app),
            "refresh" => {
                show_main(app);
                let _ = app.emit("refresh", ());
            }
            "top" => {
                update(app, |p| p.pin = if p.pin == Pin::Top { Pin::None } else { Pin::Top });
            }
            "desktop" => {
                update(app, |p| p.pin = if p.pin == Pin::Desktop { Pin::None } else { Pin::Desktop });
            }
            "see" => {
                update(app, |p| p.see_through = !p.see_through);
            }
            "start" => toggle_autostart(app),
            "disconnect" => {
                show_main(app);
                let _ = app.emit("disconnect", ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                toggle_main(tray.app_handle());
            }
        })
        .build(app)?;

    app.state::<AppState>().tray.lock().unwrap().replace(TrayItems { top, desktop, see, start });
    Ok(())
}

// ----------------------------------------------------------------------- app

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Starting MailMind again just shows the widget that's already running.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::POSITION | StateFlags::SIZE)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![get_prefs, set_pin, open_full_app])
        .setup(|app| {
            let handle = app.handle().clone();
            let file = app.path().app_config_dir()?.join("widget.json");
            let mut prefs = load_prefs(&file);
            // Dev builds never register themselves to start with Windows.
            if !prefs.autostart_offered && !cfg!(debug_assertions) {
                let _ = app.autolaunch().enable();
                prefs.autostart_offered = true;
                save_prefs(&file, &prefs);
            }
            app.manage(AppState { prefs: Mutex::new(prefs.clone()), file, tray: Mutex::new(None) });
            build_tray(&handle, &prefs)?;
            if let Some(w) = main_window(&handle) {
                let _ = w.restore_state(StateFlags::POSITION | StateFlags::SIZE);
                let _ = w.show();
            }
            apply(&handle, &prefs);
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the widget (Alt+F4) hides it to the tray; "Quit" is in the tray menu.
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("MailMind could not start");
}
