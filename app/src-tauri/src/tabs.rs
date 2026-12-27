//! Which services are tabs, where each may navigate, and how a page title maps to unread.
use std::{ops::Deref, sync::LazyLock};

use tauri::Url;

#[derive(Clone, Copy, Debug)]
pub struct Tab {
    pub id: &'static str,
    pub name: &'static str,
    pub url: &'static str,
    /// Hosts (and their subdomains) that may load inside the tab.
    hosts: &'static [&'static str],
    /// First path segments that are not chat; landing on one goes back to `url`. Login and
    /// security-check pages are deliberately absent, so they keep working.
    not_chat: &'static [&'static str],
    /// Whether it can be signed in to with a Facebook account.
    facebook_sign_in: bool,
    /// Mail numbers are shown on their own, never added to "who needs me".
    pub mail: bool,
    /// The start of an advert's address, shown to signed-out visitors, and the sign-in page to open instead.
    advert: Option<(&'static str, &'static str)>,
    /// Sign-in hosts that may hand over to a company's own sign-in page, or to more pages of
    /// their own, on any host.
    hands_over: &'static [&'static str],
}

/// What every chat tab has in common; the tabs below fill in the rest.
const CHAT: Tab =
    Tab { id: "", name: "", url: "", hosts: &[], not_chat: &[], facebook_sign_in: false, mail: false, advert: None, hands_over: &[] };
const MAIL: Tab = Tab { mail: true, ..CHAT };

const FACEBOOK_NOT_CHAT: &[&str] = &[
    "",
    "home.php",
    "watch",
    "reel",
    "reels",
    "marketplace",
    "groups",
    "gaming",
    "friends",
    "notifications",
    "stories",
    "events",
    "pages",
];
const DISCORD_NOT_CHAT: &[&str] = &["", "store", "shop", "quest-home"];
const INSTAGRAM_NOT_CHAT: &[&str] = &["", "explore", "reels", "reel", "stories"];

const MICROSOFT_SIGN_IN: &[&str] = &["login.microsoftonline.com", "login.microsoft.com"];

pub const TABS: &[Tab] = &[
    Tab { id: "whatsapp", name: "WhatsApp", url: "https://web.whatsapp.com/", hosts: &["web.whatsapp.com"], ..CHAT },
    Tab {
        id: "messenger",
        name: "Messenger",
        url: "https://www.facebook.com/messages/",
        hosts: &["facebook.com"],
        not_chat: FACEBOOK_NOT_CHAT,
        ..CHAT
    },
    // facebook.com is allowed too, for Instagram's "Log in with Facebook".
    Tab {
        id: "instagram",
        name: "Instagram",
        url: "https://www.instagram.com/direct/inbox/",
        hosts: &["instagram.com", "facebook.com"],
        not_chat: INSTAGRAM_NOT_CHAT,
        facebook_sign_in: true,
        ..CHAT
    },
    Tab {
        id: "discord",
        name: "Discord",
        url: "https://discord.com/channels/@me",
        hosts: &["discord.com"],
        not_chat: DISCORD_NOT_CHAT,
        ..CHAT
    },
    // Work accounts use microsoft.com, personal ones are sent on to live.com.
    Tab {
        id: "teams",
        name: "Teams",
        url: "https://teams.microsoft.com/v2/",
        hosts: &[
            "teams.microsoft.com",
            "teams.cloud.microsoft",
            "teams.live.com",
            "login.microsoftonline.com",
            "login.microsoft.com",
            "login.live.com",
            "account.live.com",
        ],
        hands_over: MICROSOFT_SIGN_IN,
        ..CHAT
    },
    // Signed-out visitors are sent to an advert on workspace.google.com.
    Tab {
        id: "meet",
        name: "Google Meet",
        url: "https://meet.google.com/landing",
        hosts: &["meet.google.com", "accounts.google.com", "accounts.youtube.com", "workspace.google.com"],
        advert: Some((
            "workspace.google.com/products/meet",
            "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmeet.google.com%2Flanding",
        )),
        hands_over: &["accounts.google.com"],
        ..CHAT
    },
    Tab { id: "telegram", name: "Telegram", url: "https://web.telegram.org/a/", hosts: &["web.telegram.org"], ..CHAT },
    // Sign-in passes through accounts.youtube.com and the country's accounts.google.<cc>; see `allows`.
    Tab {
        id: "gmail",
        name: "Gmail",
        url: "https://mail.google.com/mail/u/0/",
        hosts: &[
            "mail.google.com",
            "accounts.google.com",
            "accounts.youtube.com",
            "mail-attachment.googleusercontent.com",
        ],
        hands_over: &["accounts.google.com"],
        ..MAIL
    },
    Tab {
        id: "outlook",
        name: "Outlook",
        url: "https://outlook.live.com/mail/0/",
        hosts: &[
            "outlook.live.com",
            "login.live.com",
            "account.live.com",
            "login.microsoftonline.com",
            "login.microsoft.com",
            "www.microsoft.com",
            "attachment.outlook.live.net",
        ],
        advert: Some(("www.microsoft.com", "https://outlook.live.com/mail/0/?prompt=select_account")),
        ..MAIL
    },
    Tab {
        id: "outlook-work",
        name: "Outlook (work)",
        url: "https://outlook.office.com/mail/",
        hosts: &[
            "outlook.office.com",
            "outlook.office365.com",
            "outlook.cloud.microsoft",
            "login.microsoftonline.com",
            "login.microsoft.com",
            "login.live.com",
            "attachments.office.net",
        ],
        hands_over: MICROSOFT_SIGN_IN,
        ..MAIL
    },
    Tab { id: "yahoo", name: "Yahoo Mail", url: "https://mail.yahoo.com/", hosts: &["yahoo.com"], ..MAIL },
    Tab {
        id: "icloud",
        name: "iCloud Mail",
        url: "https://www.icloud.com/mail",
        hosts: &["icloud.com", "idmsa.apple.com"],
        ..MAIL
    },
    Tab { id: "proton", name: "Proton Mail", url: "https://mail.proton.me/", hosts: &["proton.me"], ..MAIL },
];

impl Tab {
    #[cfg(test)]
    pub fn find(id: &str) -> Option<&'static Tab> {
        TABS.iter().find(|t| t.id == id)
    }

    /// True for the feed and similar pages on the service's own site.
    pub fn is_not_chat(&self, url: &Url) -> bool {
        let home: Url = self.url.parse().expect("tab URLs are valid constants");
        let first = url.path_segments().and_then(|mut s| s.next()).unwrap_or("");
        url.host_str() == home.host_str() && self.not_chat.contains(&first)
    }

    /// After a security code Facebook sometimes forgets why the person came and shows its own feed.
    /// They are signed in there by then, so the service can take over again.
    fn is_lost_at_facebook(&self, url: &Url) -> bool {
        let first = url.path_segments().and_then(|mut s| s.next()).unwrap_or("");
        self.facebook_sign_in
            && is_facebook(url)
            && (FACEBOOK_NOT_CHAT.contains(&first) || ["messages", "me", "profile.php"].contains(&first))
    }

    /// Where to go instead when the site shows its feed or an advert.
    pub fn detour(&self, url: &Url) -> Option<&'static str> {
        if self.is_lost_at_facebook(url) {
            return Some(self.url);
        }
        match self.advert {
            Some((address, sign_in))
                if format!("{}{}", url.host_str().unwrap_or(""), url.path()).starts_with(address) =>
            {
                Some(sign_in)
            }
            _ => self.is_not_chat(url).then_some(self.url),
        }
    }

    /// Whether our colours belong on this page: only the service itself, not a sign-in site.
    pub fn is_own_page(&self, url: &Url) -> bool {
        // Microsoft moves its apps between addresses.
        const MOVED: &[&str] = &["outlook.cloud.microsoft", "teams.cloud.microsoft", "teams.live.com"];
        let home: Url = self.url.parse().expect("tab URLs are valid constants");
        let host = url.host_str().unwrap_or("");
        self.allows(url) && (Some(host) == home.host_str() || MOVED.contains(&host))
    }

    /// The unread number, or `None` when this title says nothing about it.
    pub fn unread(&self, title: &str, url: &Url) -> Option<u32> {
        if self.id != "gmail" {
            return Some(unread_from_title(title));
        }
        // "Inbox (3) - name - Gmail". An open mail shows its subject there, which may hold any number.
        if url.host_str() != Some("mail.google.com") {
            return Some(0); // Signed out.
        }
        let in_inbox = url.fragment().is_none_or(|f| f == "inbox");
        let folder = title.split(" - ").next().unwrap_or("").trim_end();
        in_inbox.then(|| folder.rfind('(').map_or(0, |at| unread_from_title(&folder[at..])))
    }

    /// Whether `url` may load, and whether the tab is then in a sign-in that may use any host.
    /// That ends as soon as the service itself loads again.
    pub fn admits(&self, url: &Url, signing_in: bool) -> (bool, bool) {
        if self.allows(url) {
            return (true, url.host_str().is_some_and(|host| self.hands_over.contains(&host)));
        }
        (signing_in && url.scheme() == "https", signing_in)
    }

    /// A sign-in page of this service. Links people send each other never lead to these hosts.
    pub fn signs_in_at(&self, url: &Url) -> bool {
        const SIGN_IN: &[&str] = &[
            "accounts.google.com",
            "accounts.youtube.com",
            "login.microsoftonline.com",
            "login.microsoft.com",
            "login.live.com",
            "account.live.com",
            "login.yahoo.com",
            "account.proton.me",
        ];
        const AT_FACEBOOK: &[&str] =
            &["login", "login.php", "oidc", "oauth", "checkpoint", "two_step_verification", "two_factor", "auth_platform"];
        let at_facebook = self.facebook_sign_in
            && is_facebook(url)
            // "/dialog/oauth" or "/v19.0/dialog/oauth".
            && url.path_segments().is_some_and(|parts| parts.take(3).any(|part| AT_FACEBOOK.contains(&part)));
        at_facebook
            || self.allows(url) && url.host_str().is_some_and(|host| SIGN_IN.contains(&host) || is_google_sign_in(host))
    }

    pub fn allows(&self, url: &Url) -> bool {
        url.scheme() == "https"
            && url.host_str().is_some_and(|host| {
                (matches!(self.id, "gmail" | "meet") && is_google_sign_in(host))
                    || self.hosts.iter().any(|allowed| {
                        host == *allowed || host.strip_suffix(allowed).is_some_and(|rest| rest.ends_with('.'))
                    })
            })
    }
}

/// Facebook itself, not `l.facebook.com`, which leads to links people send.
fn is_facebook(url: &Url) -> bool {
    url.scheme() == "https" && matches!(url.host_str(), Some("www.facebook.com" | "facebook.com" | "m.facebook.com" | "web.facebook.com"))
}

/// Countries with their own Google sign-in host. Any other ending could belong to someone else.
const GOOGLE_COUNTRIES: &str = "ad ae al am as at az ba be bf bg bi bj bs bt by ca cat cd cf cg ch ci cl cm cn \
    co.ao co.bw co.ck co.cr co.id co.il co.in co.jp co.ke co.kr co.ls co.ma co.mz co.nz co.th co.tz co.ug co.uk \
    co.uz co.ve co.vi co.za co.zm co.zw com.af com.ag com.ar com.au com.bd com.bh com.bn com.bo com.br com.bz \
    com.co com.cu com.cy com.do com.ec com.eg com.et com.fj com.gh com.gi com.gt com.hk com.jm com.kh com.kw \
    com.lb com.ly com.mm com.mt com.mx com.my com.na com.ng com.ni com.np com.om com.pa com.pe com.pg com.ph \
    com.pk com.pr com.py com.qa com.sa com.sb com.sg com.sl com.sv com.tj com.tr com.tw com.ua com.uy com.vc \
    com.vn cv cz de dj dk dm dz ee es fi fm fr ga ge gg gl gm gr gy hn hr ht hu ie im iq is it je jo kg ki kz \
    la li lk lt lu lv md me mg mk ml mn mu mv mw ne nl no nr nu pl pn ps pt ro rs ru rw sc se sh si sk sm sn so \
    sr st td tg tl tm tn to tt vu ws";

fn is_google_sign_in(host: &str) -> bool {
    host.strip_prefix("accounts.google.")
        .is_some_and(|end| GOOGLE_COUNTRIES.split_whitespace().any(|known| known == end))
}

/// One open website: a service, and which of the person's accounts there. Every account has its own
/// browser data, so several can be signed in at once.
#[derive(Clone, Copy, Debug)]
pub struct Account {
    /// `gmail` for the first account, then `gmail_2` and so on.
    pub id: &'static str,
    tab: &'static Tab,
}

const MOST_ACCOUNTS: usize = 9;

/// Every account there can be. A fixed list keeps ids from outside out of folder names.
pub static ACCOUNTS: LazyLock<Vec<Account>> = LazyLock::new(|| {
    let first = TABS.iter().map(|tab| Account { id: tab.id, tab });
    let more = TABS.iter().flat_map(|tab| {
        (2..=MOST_ACCOUNTS).map(move |n| Account { id: Box::leak(format!("{}_{n}", tab.id).into_boxed_str()), tab })
    });
    first.chain(more).collect()
});

impl Account {
    pub fn find(id: &str) -> Option<Account> {
        ACCOUNTS.iter().copied().find(|account| account.id == id)
    }

    /// The id of the service, which notification switches and styles go by.
    pub fn service(&self) -> &'static str {
        self.tab.id
    }
}

impl Deref for Account {
    type Target = Tab;

    fn deref(&self) -> &Tab {
        self.tab
    }
}

/// `"(3) WhatsApp"` is 3, `"(3 unread) - Yahoo Mail"` too; a title without a leading count is 0.
pub fn unread_from_title(title: &str) -> u32 {
    title
        .trim_start()
        .strip_prefix('(')
        .and_then(|rest| rest.split_once(')'))
        .and_then(|(count, _)| count.trim_end_matches(" unread").trim_end_matches('+').replace(',', "").parse().ok())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_unread_count_from_title() {
        for (title, want) in [
            ("(3) WhatsApp", 3),
            ("(20+) Messenger", 20),
            ("(1) Instagram • Messages", 1),
            ("(4) Discord | Friends", 4),
            ("• Discord | #general", 0),
            ("WhatsApp", 0),
            ("", 0),
            ("(hi) someone", 0),
            ("(7 unread) - me - Yahoo Mail", 7),
            ("(1,204) Inbox | Proton Mail", 1204),
            ("Team (5)", 0),
        ] {
            assert_eq!(unread_from_title(title), want, "{title:?}");
        }
    }

    #[test]
    fn only_the_services_own_https_hosts_stay_in_the_tab() {
        let tab = Tab::find("messenger").unwrap();
        for (url, want) in [
            ("https://www.facebook.com/messages/", true),
            ("https://facebook.com/login", true),
            ("https://notfacebook.com/", false),
            ("https://facebook.com.evil.test/", false),
            ("https://facebook.com@evil.test/", false),
            ("http://www.facebook.com/", false),
            ("file:///C:/Windows", false),
        ] {
            assert_eq!(tab.allows(&url.parse().unwrap()), want, "{url}");
        }
    }

    #[test]
    fn feed_pages_go_back_to_chat_but_login_does_not() {
        for (id, url, want) in [
            ("messenger", "https://www.facebook.com/", true),
            ("messenger", "https://www.facebook.com/?sk=welcome", true),
            ("messenger", "https://www.facebook.com/watch/", true),
            ("messenger", "https://www.facebook.com/messages/t/123", false),
            ("messenger", "https://www.facebook.com/login/?next=x", false),
            ("messenger", "https://www.facebook.com/checkpoint/start/", false),
            ("messenger", "https://www.facebook.com/two_step_verification/", false),
            ("instagram", "https://www.instagram.com/", true),
            ("instagram", "https://www.instagram.com/direct/t/1/", false),
            ("instagram", "https://www.instagram.com/accounts/login/", false),
            ("instagram", "https://www.facebook.com/", false),
            ("whatsapp", "https://web.whatsapp.com/", false),
            ("discord", "https://discord.com/", true),
            ("discord", "https://discord.com/store", true),
            ("discord", "https://discord.com/login", false),
            ("discord", "https://discord.com/channels/1/2", false),
        ] {
            assert_eq!(Tab::find(id).unwrap().is_not_chat(&url.parse().unwrap()), want, "{id} {url}");
        }
        for tab in TABS {
            assert!(!tab.is_not_chat(&tab.url.parse().unwrap()), "{} would loop", tab.id);
        }
    }

    #[test]
    fn instagram_can_log_in_with_facebook() {
        let tab = Tab::find("instagram").unwrap();
        for (url, want) in [
            ("https://www.instagram.com/direct/inbox/", true),
            ("https://www.facebook.com/oidc/", true),
            ("https://notinstagram.com/", false),
        ] {
            assert_eq!(tab.allows(&url.parse().unwrap()), want, "{url}");
        }
    }

    #[test]
    fn instagram_comes_back_from_facebooks_feed_but_not_from_its_sign_in() {
        let tab = Tab::find("instagram").unwrap();
        for (url, lost) in [
            ("https://www.facebook.com/", true),
            ("https://www.facebook.com/?sk=h_chr", true),
            ("https://www.facebook.com/home.php", true),
            ("https://www.facebook.com/login.php?next=x", false),
            ("https://www.facebook.com/two_step_verification/two_factor/", false),
            ("https://www.facebook.com/auth_platform/codesubmit/", false),
            ("https://www.facebook.com/checkpoint/", false),
            ("https://www.facebook.com/privacy/consent/", false),
            ("https://www.facebook.com/dialog/oauth", false),
        ] {
            assert_eq!(tab.detour(&url.parse().unwrap()), lost.then_some(tab.url), "{url}");
        }
        let messenger = Tab::find("messenger").unwrap();
        assert!(messenger.detour(&"https://www.facebook.com/messages/t/1".parse().unwrap()).is_none());
    }

    #[test]
    fn meet_skips_the_advert_and_keeps_calls() {
        let tab = Tab::find("meet").unwrap();
        let detour = |url: &str| tab.detour(&url.parse().unwrap());
        assert!(detour("https://workspace.google.com/products/meet/").unwrap().starts_with("https://accounts.google.com/"));
        assert_eq!(detour("https://meet.google.com/abc-defg-hij"), None);
        assert_eq!(detour("https://workspace.google.com/business/signup"), None);
        assert!(tab.allows(&"https://accounts.google.com.eg/x".parse().unwrap()));
        assert!(!tab.allows(&"https://docs.google.com/".parse().unwrap()));
    }

    #[test]
    fn gmail_counts_only_the_inbox_title() {
        let tab = Tab::find("gmail").unwrap();
        for (title, url, want) in [
            ("Inbox (3) - me - Gmail", "https://mail.google.com/mail/u/0/#inbox", Some(3)),
            ("Inbox (1,204) - me - Gmail", "https://mail.google.com/mail/u/0/", Some(1204)),
            ("Inbox - me - Gmail", "https://mail.google.com/mail/u/0/#inbox", Some(0)),
            ("Offer (5) - me - Gmail", "https://mail.google.com/mail/u/0/#inbox/FMfcg", None),
            ("Gmail", "https://accounts.google.com/v3/signin", Some(0)),
        ] {
            assert_eq!(tab.unread(title, &url.parse().unwrap()), want, "{title} {url}");
        }
    }

    #[test]
    fn mail_sign_in_stays_in_the_tab() {
        for (id, url, want) in [
            ("gmail", "https://accounts.google.com/v3/signin", true),
            ("gmail", "https://accounts.google.com.eg/accounts/SetSID", true),
            ("gmail", "https://accounts.google.de/accounts/SetSID", true),
            ("gmail", "https://accounts.google.zz/", false),
            ("gmail", "https://accounts.google.evil.test/", false),
            ("gmail", "https://accounts.google.com.evil.test/", false),
            ("gmail", "https://www.google.com/search", false),
            ("discord", "https://accounts.google.de/", false),
            ("outlook", "https://login.live.com/login.srf", true),
            ("outlook-work", "https://login.microsoftonline.com/common/", true),
            ("outlook-work", "https://outlook.cloud.microsoft/mail/", true),
            ("yahoo", "https://login.yahoo.com/", true),
            ("proton", "https://account.proton.me/authorize", true),
        ] {
            assert_eq!(Tab::find(id).unwrap().allows(&url.parse().unwrap()), want, "{id} {url}");
        }
    }

    #[test]
    fn other_sign_in_pages_are_let_in_only_during_sign_in() {
        let walk = |id: &str, urls: &[&str]| {
            let tab = Tab::find(id).unwrap();
            urls.iter().fold((true, false), |(_, signing_in), url| tab.admits(&url.parse().unwrap(), signing_in)).0
        };
        let (login, company) = ("https://login.microsoftonline.com/common/", "https://sso.company.test/adfs");
        let mail = "https://outlook.office.com/mail/";
        assert!(walk("outlook-work", &[mail, login, company, "https://mfa.company.test/", login, mail]));
        assert!(walk("outlook-work", &[login, company, "https://mfa.company.test/"]));
        assert!(walk("teams", &[login, company]));
        assert!(walk("gmail", &["https://accounts.google.com/v3/signin", "https://gds.google.com/web/landing"]));
        assert!(!walk("outlook-work", &[mail, company]));
        assert!(!walk("outlook-work", &[login, mail, company]), "sign-in is over");
        assert!(!walk("outlook-work", &[login, "http://sso.company.test/"]));
        assert!(!walk("outlook", &[login, company]), "personal accounts have no company page");
        assert!(!walk("discord", &["https://discord.com/login", company]));
    }

    #[test]
    fn only_a_new_window_for_signing_in_stays_in_the_tab() {
        for (id, url, stays) in [
            ("gmail", "https://accounts.google.com/v3/signin", true),
            ("teams", "https://login.microsoftonline.com/common/", true),
            ("yahoo", "https://login.yahoo.com/", true),
            ("messenger", "https://l.facebook.com/l.php?u=x", false),
            ("instagram", "https://l.instagram.com/?u=x", false),
            ("instagram", "https://www.facebook.com/v19.0/dialog/oauth?x", true),
            ("instagram", "https://www.facebook.com/login.php?next=x", true),
            ("instagram", "https://l.facebook.com/login?u=x", false),
            ("instagram", "https://www.facebook.com/someone", false),
            ("instagram", "https://www.facebook.com/dialog/share?u=x", false),
            ("yahoo", "https://news.yahoo.com/", false),
            ("outlook", "https://www.microsoft.com/windows", false),
            ("discord", "https://accounts.google.com/", false),
        ] {
            assert_eq!(Tab::find(id).unwrap().signs_in_at(&url.parse().unwrap()), stays, "{id} {url}");
        }
    }

    #[test]
    fn accounts_have_their_own_ids_and_share_their_service() {
        let second = Account::find("outlook-work_2").unwrap();
        assert_eq!((second.id, second.service(), second.name), ("outlook-work_2", "outlook-work", "Outlook (work)"));
        assert_eq!(Account::find("gmail").unwrap().service(), "gmail");
        for id in ["gmail_1", "gmail_10", "gmail_2/..", "nope_2", ""] {
            assert!(Account::find(id).is_none(), "{id}");
        }
        let ids: std::collections::BTreeSet<_> = ACCOUNTS.iter().map(|a| a.id).collect();
        assert_eq!(ids.len(), TABS.len() * MOST_ACCOUNTS);
    }

    #[test]
    fn outlooks_advert_is_replaced_by_its_sign_in() {
        let tab = Tab::find("outlook").unwrap();
        let sign_in = tab.detour(&"https://www.microsoft.com/en-us/outlook".parse().unwrap()).unwrap();
        let sign_in: Url = sign_in.parse().unwrap();
        assert!(tab.allows(&sign_in) && tab.detour(&sign_in).is_none());
    }

    #[test]
    fn our_colours_stay_off_sign_in_sites() {
        let own = |id: &str, url: &str| Tab::find(id).unwrap().is_own_page(&url.parse().unwrap());
        assert!(own("discord", "https://discord.com/channels/@me"));
        assert!(own("outlook-work", "https://outlook.cloud.microsoft/mail/"));
        assert!(!own("instagram", "https://www.facebook.com/oidc/"));
        assert!(!own("outlook", "https://login.live.com/"));
    }
}
