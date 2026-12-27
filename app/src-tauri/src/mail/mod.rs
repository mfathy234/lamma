//! Mail that Lamma shows itself, for accounts the person connected. Messages are fetched when
//! needed and kept in memory only; the one thing on disk is the encrypted sign-in key.
mod auth;
mod clean;
pub mod commands;
mod gmail;
mod graph;
mod http;
mod watch;

use std::{
    collections::BTreeMap,
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard, PoisonError, atomic::AtomicU64},
    time::{Duration, Instant},
};

use auth::{Kind, Registration, Tokens};
use http::Api;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Url};
pub use watch::start;

use crate::{tabs::{ACCOUNTS, Account}, vault};

/// Renewed this long before it ends, so it never ends on the way.
const MARGIN: Duration = Duration::from_secs(120);

/// What can go wrong; the interface puts it into words.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum MailError {
    /// The key no longer works, so the person has to sign in again.
    SignedOut,
    Offline,
    Limited,
    Refused,
    Cancelled,
    BadRegistration,
    BadAddress,
    /// It may or may not have been sent.
    Unsure,
    Gone,
    Locked,
    Failed,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Folder {
    Inbox,
    Sent,
    Trash,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Action {
    Read,
    Unread,
    Archive,
    Trash,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Person {
    pub name: String,
    pub address: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Summary {
    pub id: String,
    pub from: Person,
    pub to: Vec<Person>,
    pub subject: String,
    pub snippet: String,
    /// Milliseconds since 1970.
    pub at: i64,
    pub unread: bool,
}

#[derive(Debug, Serialize)]
pub struct Page {
    pub items: Vec<Summary>,
    pub next: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Attachment {
    pub id: String,
    pub name: String,
    pub size: u64,
}

#[derive(Debug, Serialize)]
pub struct Content {
    pub summary: Summary,
    pub cc: Vec<Person>,
    /// Where the sender wants answers, if not at their own address.
    #[serde(rename = "replyTo")]
    pub reply_to: Vec<Person>,
    pub text: String,
    /// Already made safe.
    pub html: Option<String>,
    /// Pictures from the internet were left out.
    pub blocked: bool,
    pub attachments: Vec<Attachment>,
}

pub struct File {
    pub name: String,
    pub bytes: Vec<u8>,
}

pub struct Draft {
    pub to: Vec<Person>,
    pub cc: Vec<Person>,
    pub subject: String,
    pub text: String,
    pub reply_to: Option<String>,
}

#[derive(Default)]
pub struct Peek {
    pub unread: u32,
    pub latest: Vec<Summary>,
}

/// What is kept on disk for a connected account, encrypted.
#[derive(Clone, Deserialize, Serialize)]
struct Saved {
    registration: Registration,
    refresh: String,
    address: String,
}

struct Connected {
    saved: Saved,
    access: Option<(String, Instant)>,
}

#[derive(Default)]
pub struct Mail {
    accounts: Mutex<BTreeMap<&'static str, Connected>>,
    /// One renewal at a time per account: a second one would find its key already used.
    renewals: Mutex<BTreeMap<&'static str, Arc<Mutex<()>>>>,
    /// Counts sign-ins, so that a newer one or "cancel" ends the one that waits.
    turn: AtomicU64,
    watch: watch::Watch,
}

fn open<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn file(app: &AppHandle, id: &str) -> Result<PathBuf, MailError> {
    let dir = app.path().app_local_data_dir().map_err(|_| MailError::Failed)?;
    Ok(dir.join("mail").join(format!("{id}.bin")))
}

fn account(id: &str) -> Result<(Account, Kind), MailError> {
    let account = Account::find(id).ok_or(MailError::Failed)?;
    Ok((account, Kind::of(account.service()).ok_or(MailError::Failed)?))
}

fn save(app: &AppHandle, id: &str, saved: &Saved) -> Result<(), MailError> {
    vault::save(&file(app, id)?, saved).map_err(|e| {
        eprintln!("could not keep the sign-in of {id}: {e}");
        MailError::Failed
    })
}

/// Reads the saved sign-ins.
fn load(app: &AppHandle) {
    let mail = app.state::<Mail>();
    for one in ACCOUNTS.iter().filter(|one| Kind::of(one.service()).is_some()) {
        let Ok(path) = file(app, one.id) else { return };
        match vault::load::<Saved>(&path) {
            Ok(Some(saved)) => {
                open(&mail.accounts).insert(one.id, Connected { saved, access: None });
            }
            Ok(None) => {}
            Err(e) => eprintln!("could not read the sign-in of {}: {e}", one.id),
        }
    }
}

fn base(kind: Kind) -> Url {
    let base = match kind {
        Kind::Gmail => gmail::BASE,
        Kind::Microsoft { .. } => graph::BASE,
    };
    base.parse().expect("service addresses are valid constants")
}

fn address(kind: Kind, api: &Api) -> Result<String, MailError> {
    match kind {
        Kind::Gmail => gmail::address(api),
        Kind::Microsoft { .. } => graph::address(api),
    }
}

/// A working connection for an account, with a new key if the old one has ended.
fn api(app: &AppHandle, id: &str) -> Result<(Kind, Api, String), MailError> {
    let (account, kind) = account(id)?;
    let mail = app.state::<Mail>();
    let http = http::client()?;
    let (saved, token) = mail.current(account.id)?;
    if let Some(token) = token {
        return Ok((kind, Api { base: base(kind), token, http }, saved.address));
    }
    let renewal = open(&mail.renewals).entry(account.id).or_default().clone();
    let _renewal = open(&renewal);
    // Someone else may have renewed it while we waited.
    let (saved, token) = mail.current(account.id)?;
    if let Some(token) = token {
        return Ok((kind, Api { base: base(kind), token, http }, saved.address));
    }
    let tokens = auth::renew(kind, &saved.registration, &saved.refresh)?;
    let next = Saved { refresh: tokens.refresh.clone().unwrap_or_else(|| saved.refresh.clone()), ..saved.clone() };
    let token = tokens.access.clone();
    if !mail.renewed(account.id, &saved.refresh, connected(next.clone(), &tokens), || {
        if next.refresh != saved.refresh {
            // If that fails (and is logged), it works until Lamma closes; then they sign in again.
            let _ = save(app, account.id, &next);
        }
    }) {
        return Err(MailError::SignedOut);
    }
    Ok((kind, Api { base: base(kind), token, http }, saved.address))
}

impl Mail {
    /// The sign-in, and its key if that still works.
    fn current(&self, id: &str) -> Result<(Saved, Option<String>), MailError> {
        let accounts = open(&self.accounts);
        let one = accounts.get(id).ok_or(MailError::SignedOut)?;
        let token = one.access.as_ref().filter(|(_, ends)| Instant::now() < *ends).map(|(token, _)| token.clone());
        Ok((one.saved.clone(), token))
    }

    /// Keeps a renewed sign-in, unless it was disconnected or replaced while we asked.
    /// `write` runs before anyone can do either.
    fn renewed(&self, id: &str, used: &str, next: Connected, write: impl FnOnce()) -> bool {
        let mut accounts = open(&self.accounts);
        let Some(one) = accounts.get_mut(id).filter(|one| one.saved.refresh == used) else { return false };
        write();
        *one = next;
        true
    }
}

fn connected(saved: Saved, tokens: &Tokens) -> Connected {
    let ends = Instant::now() + tokens.lasts.saturating_sub(MARGIN);
    Connected { saved, access: Some((tokens.access.clone(), ends)) }
}

/// Does one thing with an account.
fn with<T>(app: &AppHandle, id: &str, work: impl FnOnce(Kind, &Api, &str) -> Result<T, MailError>) -> Result<T, MailError> {
    let (kind, api, address) = api(app, id)?;
    let result = work(kind, &api, &address);
    if matches!(result, Err(MailError::SignedOut))
        && let Some(one) = open(&app.state::<Mail>().accounts).get_mut(id)
    {
        // Ended early; the next try asks for a new key.
        one.access = None;
    }
    result
}

/// Like `disconnect`, for any mail account; those Lamma cannot show itself have nothing to forget.
pub fn forget(app: &AppHandle, id: &str) -> Result<(), MailError> {
    if account(id).is_ok() { disconnect(app, id) } else { Ok(()) }
}

/// Forgets a connected account here. Nothing happens when it is not connected.
fn disconnect(app: &AppHandle, id: &str) -> Result<(), MailError> {
    let (account, _) = account(id)?;
    let mail = app.state::<Mail>();
    // Held for both, so a renewal cannot write the file again in between.
    let mut accounts = open(&mail.accounts);
    vault::remove(&file(app, account.id)?).map_err(|_| MailError::Failed)?;
    accounts.remove(account.id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn signed_in(refresh: &str) -> Connected {
        let registration = serde_json::from_value(serde_json::json!({ "clientId": "id", "clientSecret": null, "tenant": null })).unwrap();
        let saved = Saved { registration, refresh: refresh.into(), address: "a@b.example".into() };
        connected(saved, &Tokens { access: "key".into(), refresh: None, lasts: Duration::from_secs(3600) })
    }

    #[test]
    fn a_late_renewal_does_not_undo_a_disconnect_or_a_new_sign_in() {
        let mail = Mail::default();
        assert!(!mail.renewed("gmail", "old", signed_in("next"), || panic!("wrote a file")));
        open(&mail.accounts).insert("gmail", signed_in("other"));
        assert!(!mail.renewed("gmail", "old", signed_in("next"), || panic!("wrote a file")));
        assert!(mail.renewed("gmail", "other", signed_in("next"), || {}));
        assert_eq!(mail.current("gmail").unwrap().0.refresh, "next");
    }
}
