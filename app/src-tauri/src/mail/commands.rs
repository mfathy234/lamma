//! What the interface may ask for.
use std::{path::Path, sync::atomic::Ordering};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::{
    Action, Content, Draft, Folder, Mail, MailError, Page, Person, Saved, account, address, auth, base, connected,
    gmail, graph,
    auth::{Kind, Registration},
    http::{self, Api},
    open, save, with,
};
use crate::{lock, webtabs};

const MOST_SEARCH: usize = 200;

#[derive(Clone, Serialize)]
pub struct MailAccount {
    id: &'static str,
    address: String,
}

/// Runs away from the interface's thread, and never while Lamma is locked.
async fn aside<T: Send + 'static>(
    app: &AppHandle,
    work: impl FnOnce(&AppHandle) -> Result<T, MailError> + Send + 'static,
) -> Result<T, MailError> {
    if lock::is_locked(app) {
        return Err(MailError::Locked);
    }
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || work(&app)).await.unwrap_or(Err(MailError::Failed))
}

#[tauri::command]
pub fn mail_accounts(app: AppHandle) -> Vec<MailAccount> {
    let mail = app.state::<Mail>();
    let accounts = open(&mail.accounts);
    accounts.iter().map(|(id, one)| MailAccount { id, address: one.saved.address.clone() }).collect()
}

#[tauri::command]
pub async fn mail_connect(app: AppHandle, id: String, registration: Registration) -> Result<(), MailError> {
    aside(&app, move |app| {
        let (account, kind) = account(&id)?;
        let registration = registration.tidy()?;
        let mail = app.state::<Mail>();
        let turn = mail.turn.fetch_add(1, Ordering::Relaxed) + 1;
        let gave_up = || mail.turn.load(Ordering::Relaxed) != turn;
        let tokens = auth::sign_in(kind, &registration, webtabs::open_externally, gave_up)?;
        let refresh = tokens.refresh.clone().ok_or(MailError::Refused)?;
        let api = Api { base: base(kind), token: tokens.access.clone(), http: http::client()? };
        let saved = Saved { registration, refresh, address: address(kind, &api)? };
        {
            let mut accounts = open(&mail.accounts);
            save(app, account.id, &saved)?;
            accounts.insert(account.id, connected(saved, &tokens));
        }
        crate::tray::show_window(app);
        Ok(())
    })
    .await
}

#[tauri::command]
pub fn mail_cancel(app: AppHandle) {
    app.state::<Mail>().turn.fetch_add(1, Ordering::Relaxed);
}

#[tauri::command]
pub async fn mail_disconnect(app: AppHandle, id: String) -> Result<(), MailError> {
    aside(&app, move |app| super::disconnect(app, &id)).await
}

/// Which connected accounts are shown here, so only those are checked for new mail.
#[tauri::command]
pub fn mail_watch(app: AppHandle, ids: Vec<String>) {
    app.state::<Mail>().watch.set(ids);
}

#[tauri::command]
pub async fn mail_list(
    app: AppHandle,
    id: String,
    folder: Folder,
    search: String,
    cursor: Option<String>,
) -> Result<Page, MailError> {
    aside(&app, move |app| {
        let search: String = search.trim().chars().take(MOST_SEARCH).collect();
        with(app, &id, |kind, api, _| match kind {
            Kind::Gmail => gmail::list(api, folder, &search, cursor.as_deref()),
            Kind::Microsoft { .. } => graph::list(api, folder, &search, cursor.as_deref()),
        })
    })
    .await
}

#[tauri::command]
pub async fn mail_read(app: AppHandle, id: String, message: String, pictures: bool) -> Result<Content, MailError> {
    aside(&app, move |app| {
        with(app, &id, |kind, api, _| match kind {
            Kind::Gmail => gmail::read(api, &message, pictures),
            Kind::Microsoft { .. } => graph::read(api, &message, pictures),
        })
    })
    .await
}

#[tauri::command]
pub async fn mail_act(app: AppHandle, id: String, message: String, action: Action) -> Result<(), MailError> {
    aside(&app, move |app| {
        with(app, &id, |kind, api, _| match kind {
            Kind::Gmail => gmail::act(api, &message, action),
            Kind::Microsoft { .. } => graph::act(api, &message, action),
        })?;
        app.state::<Mail>().watch.check_now(&id);
        Ok(())
    })
    .await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Typed {
    to: String,
    cc: String,
    subject: String,
    text: String,
    reply_to: Option<String>,
}

/// "a@b.c, Mona <m@d.e>" as single addresses.
fn addresses(typed: &str) -> Result<Vec<Person>, MailError> {
    let one = |part: &str| {
        let address = part.rsplit_once('<').map_or(part, |(_, rest)| rest.trim_end_matches('>')).trim();
        let good = address.split_once('@').is_some_and(|(name, host)| !name.is_empty() && host.contains('.'))
            && address.matches('@').count() == 1
            && !address.contains(|c: char| c.is_whitespace() || c.is_control() || "<>\"(),;:\\".contains(c));
        good.then(|| Person { name: String::new(), address: address.into() }).ok_or(MailError::BadAddress)
    };
    typed.split([',', ';']).map(str::trim).filter(|part| !part.is_empty()).map(one).collect()
}

#[tauri::command]
pub async fn mail_send(app: AppHandle, id: String, draft: Typed) -> Result<(), MailError> {
    aside(&app, move |app| {
        let to = addresses(&draft.to)?;
        if to.is_empty() {
            return Err(MailError::BadAddress);
        }
        let subject = draft.subject.replace(['\r', '\n'], " ");
        let draft = Draft { to, cc: addresses(&draft.cc)?, subject, text: draft.text, reply_to: draft.reply_to };
        with(app, &id, |kind, api, from| match kind {
            Kind::Gmail => gmail::send(api, from, &draft),
            Kind::Microsoft { .. } => graph::send(api, &draft),
        })
    })
    .await
}

/// Turns the reading direction, which can make "x\u{202e}fdp.exe" look like a PDF.
fn turns_text(c: char) -> bool {
    matches!(c, '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
}

/// A name without folders, tricks or characters Windows refuses.
fn file_name(name: &str) -> String {
    let refused = |c: char| c.is_control() || turns_text(c) || "<>:\"/\\|?*".contains(c);
    let safe: String = name.chars().map(|c| if refused(c) { '_' } else { c }).take(120).collect();
    let safe = safe.trim_matches(['.', ' ']);
    let stem = safe.split('.').next().unwrap_or_default().to_ascii_uppercase();
    let device = ["CON", "PRN", "AUX", "NUL"].contains(&stem.as_str())
        || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")));
    if safe.is_empty() || device { format!("attachment_{safe}") } else { safe.to_owned() }
}

/// Saves next to what is there, never over it.
fn write_new(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<String> {
    use std::io::Write;
    let (stem, end) = name.rsplit_once('.').map_or((name, String::new()), |(stem, end)| (stem, format!(".{end}")));
    for n in 0..1000 {
        let name = if n == 0 { name.to_owned() } else { format!("{stem} ({n}){end}") };
        match std::fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&name)) {
            Ok(mut file) => {
                file.write_all(bytes)?;
                // Tells Windows it came from the internet, so it warns before opening a program.
                // Not every disk can keep this mark.
                if let Err(e) = std::fs::write(dir.join(format!("{name}:Zone.Identifier")), "[ZoneTransfer]\r\nZoneId=3\r\n") {
                    eprintln!("could not mark an attachment as downloaded: {e}");
                }
                return Ok(name);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e),
        }
    }
    Err(std::io::ErrorKind::AlreadyExists.into())
}

/// Saves an attachment to Downloads and returns its name there. It is never opened for the person.
#[tauri::command]
pub async fn mail_save_attachment(
    app: AppHandle,
    id: String,
    message: String,
    attachment: String,
) -> Result<String, MailError> {
    aside(&app, move |app| {
        let file = with(app, &id, |kind, api, _| match kind {
            Kind::Gmail => gmail::attachment(api, &message, &attachment),
            Kind::Microsoft { .. } => graph::attachment(api, &message, &attachment),
        })?;
        let dir = app.path().download_dir().map_err(|_| MailError::Failed)?;
        write_new(&dir, &file_name(&file.name), &file.bytes).map_err(|e| {
            eprintln!("could not save an attachment: {e}");
            MailError::Failed
        })
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_typed_addresses() {
        let found = addresses("a@b.co; Mona Ali <m.a@d.example>, ").unwrap();
        assert_eq!(found.iter().map(|one| one.address.as_str()).collect::<Vec<_>>(), ["a@b.co", "m.a@d.example"]);
        for wrong in ["a", "a@b", "@b.co", "a@b.co x@y.co", "a@b.co\r\nBcc: x@y.co"] {
            assert_eq!(addresses(wrong).err(), Some(MailError::BadAddress), "{wrong:?}");
        }
    }

    #[test]
    fn an_attachment_stays_in_downloads() {
        assert_eq!(file_name("..\\..\\Startup\\x.exe"), "_.._Startup_x.exe");
        assert_eq!(file_name("NUL.txt"), "attachment_NUL.txt");
        assert_eq!(file_name("..."), "attachment_");
        assert_eq!(file_name("x\u{202e}fdp.exe"), "x_fdp.exe");
        assert_eq!(file_name("تقرير.pdf"), "تقرير.pdf");
    }

    #[test]
    fn never_writes_over_a_file() {
        let dir = std::env::temp_dir().join(format!("lamma-files-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(write_new(&dir, "a.pdf", b"1").unwrap(), "a.pdf");
        assert_eq!(write_new(&dir, "a.pdf", b"2").unwrap(), "a (1).pdf");
        assert_eq!(std::fs::read(dir.join("a.pdf")).unwrap(), b"1");
        #[cfg(windows)]
        assert!(std::fs::read_to_string(dir.join("a.pdf:Zone.Identifier")).unwrap().contains("ZoneId=3"));
        std::fs::remove_dir_all(dir).unwrap();
    }
}
