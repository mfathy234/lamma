//! Apps we only open. Links are fixed here, so the interface can never ask for another one.
struct External {
    id: &'static str,
    /// Used when the app has registered this link type with Windows.
    scheme: &'static str,
    link: &'static str,
    /// Used when the app is not installed.
    web: &'static str,
}

const EXTERNAL: &[External] = &[
    External { id: "signal", scheme: "sgnl", link: "sgnl://", web: "https://signal.org/download/" },
    External { id: "slack", scheme: "slack", link: "slack://open", web: "https://app.slack.com/client" },
    External { id: "teams-personal", scheme: "msteams", link: "msteams://", web: "https://teams.live.com/" },
];

#[cfg(windows)]
fn installed(scheme: &str) -> bool {
    windows_registry::CLASSES_ROOT.open(scheme).is_ok()
}

#[cfg(not(windows))]
fn installed(_: &str) -> bool {
    false
}

fn target(id: &str, installed: impl Fn(&str) -> bool) -> Option<&'static str> {
    let app = EXTERNAL.iter().find(|app| app.id == id)?;
    Some(if installed(app.scheme) { app.link } else { app.web })
}

pub fn launch(id: &str) -> Result<(), String> {
    let target = target(id, installed).ok_or_else(|| format!("unknown app {id:?}"))?;
    open::that_detached(target).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_the_app_or_its_website() {
        assert_eq!(target("slack", |s| s == "slack"), Some("slack://open"));
        assert_eq!(target("slack", |_| false), Some("https://app.slack.com/client"));
        assert_eq!(target("calc", |_| true), None);
    }
}
