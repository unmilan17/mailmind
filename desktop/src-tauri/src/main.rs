// No console window behind the widget in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mailmind_widget_lib::run()
}
