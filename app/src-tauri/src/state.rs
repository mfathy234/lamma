//! What we can truthfully say about a web tab: whether its page opened, and the unread number
//! in its title. We cannot see whether the person is signed in or whether chats have loaded.
use std::{collections::BTreeMap, sync::Mutex};

use serde::Serialize;

use crate::tabs::ACCOUNTS;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Page {
    Opening,
    Open,
    Failed,
}

impl Page {
    /// The state once a navigation has ended.
    pub fn after(self, ok: bool, interrupted: bool) -> Self {
        match (ok, interrupted) {
            (true, _) => Self::Open,
            (false, true) => self,
            (false, false) => Self::Failed,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct TabState {
    pub id: &'static str,
    pub page: Page,
    pub unread: u32,
    /// It plays sound right now.
    pub sound: bool,
}

pub struct TabStates(Mutex<BTreeMap<&'static str, TabState>>);

impl TabStates {
    pub fn new() -> Self {
        let opening = |id| (id, TabState { id, page: Page::Opening, unread: 0, sound: false });
        Self(Mutex::new(ACCOUNTS.iter().map(|tab| opening(tab.id)).collect()))
    }

    /// Those with something to tell; the rest are as they were at the start.
    pub fn all(&self) -> Vec<TabState> {
        self.lock().values().filter(|s| s.page != Page::Opening || s.unread > 0 || s.sound).copied().collect()
    }

    /// Unread chats. Mail is left out: an inbox can hold thousands.
    pub fn unread(&self) -> u32 {
        let states = self.lock();
        ACCOUNTS.iter().filter(|tab| !tab.mail).filter_map(|tab| states.get(tab.id)).map(|s| s.unread).sum()
    }

    /// Applies `change` and returns the new state, or `None` when nothing changed.
    pub fn update(&self, id: &str, change: impl FnOnce(TabState) -> TabState) -> Option<TabState> {
        let mut states = self.lock();
        let slot = states.get_mut(id)?;
        let next = change(*slot);
        if next == *slot {
            return None;
        }
        *slot = next;
        Some(next)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, BTreeMap<&'static str, TabState>> {
        // The map holds plain values, so it is still valid if another thread panicked.
        self.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_outside_link_does_not_look_like_a_failure() {
        assert_eq!(Page::Open.after(false, true), Page::Open);
        assert_eq!(Page::Open.after(false, false), Page::Failed);
        assert_eq!(Page::Failed.after(true, false), Page::Open);
    }

    #[test]
    fn reports_only_real_changes() {
        let states = TabStates::new();
        assert!(states.all().is_empty());

        let changed = states.update("whatsapp", |s| TabState { unread: 28, ..s }).unwrap();
        assert_eq!((changed.id, changed.unread), ("whatsapp", 28));
        assert_eq!(states.update("whatsapp", |s| TabState { unread: 28, ..s }), None);
        assert_eq!(states.update("nope", |s| TabState { unread: 1, ..s }), None);
        assert_eq!(states.all().len(), 1);
        states.update("gmail", |s| TabState { unread: 3000, ..s });
        assert_eq!(states.unread(), 28);
    }
}
