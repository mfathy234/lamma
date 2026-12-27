//! Looks for new mail once a minute, for the accounts Lamma shows itself.
use std::{
    collections::BTreeMap,
    sync::{Condvar, Mutex},
    time::{Duration, Instant},
};

use tauri::{AppHandle, Emitter, Manager};

use super::{Kind, Mail, MailError, Peek, Summary, account, gmail, graph, open, with};
use crate::{notify, state::{Page, TabState}, webtabs};

const EVERY: Duration = Duration::from_secs(60);

#[derive(Default)]
struct Wanted {
    ids: Vec<String>,
    /// To be looked at right away.
    due: Vec<String>,
    last_round: Option<Instant>,
}

#[derive(Default)]
pub struct Watch {
    wanted: Mutex<Wanted>,
    changed: Condvar,
}

impl Watch {
    pub fn set(&self, ids: Vec<String>) {
        *open(&self.wanted) = Wanted { due: ids.clone(), ids, last_round: None };
        self.changed.notify_one();
    }

    pub fn check_now(&self, id: &str) {
        open(&self.wanted).due.push(id.into());
        self.changed.notify_one();
    }

    /// Waits for the next round and says whom to look at.
    fn next(&self) -> Vec<String> {
        let guard = open(&self.wanted);
        let left = guard.last_round.map_or(EVERY, |at| EVERY.saturating_sub(at.elapsed()));
        let waited = self.changed.wait_timeout_while(guard, left, |wanted| wanted.due.is_empty());
        let (mut wanted, waited) = waited.unwrap_or_else(std::sync::PoisonError::into_inner);
        let mut due = std::mem::take(&mut wanted.due);
        due.dedup();
        if waited.timed_out() || wanted.last_round.is_none() {
            wanted.last_round = Some(Instant::now());
            return wanted.ids.clone();
        }
        due.retain(|id| wanted.ids.contains(id));
        due
    }
}

/// The mails that came after `last`, oldest first, and the time of the newest. The first look
/// only takes note, or everything unread would be announced at every start.
fn news(last: Option<i64>, latest: &[Summary]) -> (Vec<&Summary>, i64) {
    let newest = latest.iter().map(|mail| mail.at).chain(last).max().unwrap_or(0);
    let mut fresh: Vec<_> = latest.iter().filter(|mail| last.is_some_and(|last| mail.at > last)).collect();
    fresh.sort_by_key(|mail| mail.at);
    (fresh, newest)
}

fn look(app: &AppHandle, id: &str, known: &[Summary]) -> Result<Peek, MailError> {
    with(app, id, |kind, api, _| match kind {
        Kind::Gmail => gmail::peek(api, known),
        Kind::Microsoft { .. } => graph::peek(api),
    })
}

pub fn start(app: &AppHandle) {
    super::load(app);
    let app = app.clone();
    std::thread::spawn(move || {
        let mut seen = BTreeMap::<&'static str, i64>::new();
        let mut known = BTreeMap::<&'static str, Vec<Summary>>::new();
        loop {
            for id in app.state::<Mail>().watch.next() {
                let Ok((tab, _)) = account(&id) else { continue };
                let peek = look(&app, tab.id, known.get(tab.id).map_or(&[], Vec::as_slice));
                let page = if peek.is_ok() { Page::Open } else { Page::Failed };
                let unread = peek.as_ref().map_or(0, |peek| peek.unread);
                webtabs::publish(&app, tab.id, |s| TabState { page, unread, ..s });
                let Ok(peek) = peek else {
                    if matches!(peek, Err(MailError::SignedOut)) {
                        // Another person may sign in here next.
                        seen.remove(tab.id);
                        known.remove(tab.id);
                    }
                    continue;
                };
                let (fresh, newest) = news(seen.get(tab.id).copied(), &peek.latest);
                seen.insert(tab.id, newest);
                for mail in &fresh {
                    notify::arrived(&app, tab, &mail.from.name, &mail.subject);
                }
                if !fresh.is_empty()
                    && let Err(e) = app.emit_to(webtabs::UI, "mail-new", tab.id)
                {
                    eprintln!("could not tell the interface about new mail: {e}");
                }
                known.insert(tab.id, peek.latest);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mail(at: i64) -> Summary {
        Summary {
            id: at.to_string(),
            from: Default::default(),
            to: vec![],
            subject: String::new(),
            snippet: String::new(),
            at,
            unread: true,
        }
    }

    #[test]
    fn a_change_looks_at_one_account_only() {
        let watch = Watch::default();
        watch.set(vec!["gmail".into(), "outlook".into()]);
        assert_eq!(watch.next(), ["gmail", "outlook"]);
        watch.check_now("outlook");
        watch.check_now("outlook");
        assert_eq!(watch.next(), ["outlook"]);
        watch.check_now("gone");
        assert!(watch.next().is_empty());
    }

    #[test]
    fn announces_only_what_came_since() {
        let latest = [mail(30), mail(20), mail(10)];
        assert_eq!((news(None, &latest).0.len(), news(None, &latest).1), (0, 30));
        let (fresh, newest) = news(Some(10), &latest);
        assert_eq!((fresh.iter().map(|m| m.at).collect::<Vec<_>>(), newest), (vec![20, 30], 30));
        assert_eq!(news(Some(30), &[]).1, 30, "reading them all does not start over");
        assert_eq!(news(None, &[]).1, 0);
    }
}
