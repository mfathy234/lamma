/// Listing the commands puts them under the permission system, so only webviews named in
/// capabilities/ can call them.
const COMMANDS: &[&str] = &[
    "tab_states",
    "app_version",
    "check_update",
    "install_update",
    "show_tab",
    "hide_tabs",
    "reload_tab",
    "open_tab_in_browser",
    "launch_app",
    "set_close_to_tray",
    "set_tabs_dark",
    "set_open_tabs",
    "set_site_styles",
    "forget_account",
    "show_mar3y",
    "show_main_window",
    "set_notification_rules",
    "sharing_app",
    "mail_accounts",
    "mail_connect",
    "mail_cancel",
    "mail_disconnect",
    "mail_watch",
    "mail_list",
    "mail_read",
    "mail_act",
    "mail_send",
    "mail_save_attachment",
    "lock_state",
    "lock_now",
    "unlock",
    "set_lock",
    "set_lock_after",
    "starts_with_windows",
    "set_starts_with_windows",
    "set_switcher_key",
];

fn main() {
    let manifest = tauri_build::AppManifest::new().commands(COMMANDS);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest)).expect("tauri build script failed");
}
