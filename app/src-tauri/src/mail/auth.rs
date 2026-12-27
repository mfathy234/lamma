//! Signing in to Gmail and Outlook the official way: in the person's own browser, which hands us
//! a key that only works for mail. We never see the password.
use std::{
    io::{BufRead, BufReader, Write},
    net::{TcpListener, TcpStream},
    time::{Duration, Instant},
};

use oauth2::{
    AuthUrl, AuthorizationCode, ClientId, ClientSecret, CsrfToken, PkceCodeChallenge, RedirectUrl, RefreshToken,
    RequestTokenError, Scope, TokenResponse, TokenUrl,
    basic::{BasicClient, BasicErrorResponseType, BasicTokenResponse},
};
use serde::{Deserialize, Serialize};
use tauri::Url;

use super::MailError;

const PATIENCE: Duration = Duration::from_secs(300);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Gmail,
    Microsoft { tenant: &'static str },
}

impl Kind {
    pub fn of(service: &str) -> Option<Self> {
        match service {
            "gmail" => Some(Self::Gmail),
            "outlook" => Some(Self::Microsoft { tenant: "consumers" }),
            "outlook-work" => Some(Self::Microsoft { tenant: "organizations" }),
            _ => None,
        }
    }
}

/// The person's own registration with Google or Microsoft.
#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Registration {
    client_id: String,
    client_secret: Option<String>,
    tenant: Option<String>,
}

impl Registration {
    /// The parts without surrounding spaces, or an error if they cannot be right.
    pub fn tidy(self) -> Result<Self, MailError> {
        let keep = |text: Option<String>| text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty());
        let tidy = Self {
            client_id: self.client_id.trim().to_owned(),
            client_secret: keep(self.client_secret),
            tenant: keep(self.tenant),
        };
        let plain = |text: &str| text.chars().all(|c| c.is_ascii_alphanumeric() || ".-_".contains(c));
        let good = !tidy.client_id.is_empty()
            && plain(&tidy.client_id)
            && tidy.tenant.as_deref().is_none_or(plain);
        if good { Ok(tidy) } else { Err(MailError::BadRegistration) }
    }
}

struct Endpoints {
    auth: String,
    token: String,
    /// The host the provider accepts for a return address on any port.
    host: &'static str,
    scopes: &'static [&'static str],
    extra: &'static [(&'static str, &'static str)],
}

fn endpoints(kind: Kind, registration: &Registration) -> Endpoints {
    match kind {
        Kind::Gmail => Endpoints {
            auth: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token: "https://oauth2.googleapis.com/token".into(),
            host: "127.0.0.1",
            scopes: &["https://www.googleapis.com/auth/gmail.modify"],
            extra: &[("access_type", "offline"), ("prompt", "consent")],
        },
        Kind::Microsoft { tenant } => {
            let base = format!(
                "https://login.microsoftonline.com/{}/oauth2/v2.0",
                registration.tenant.as_deref().unwrap_or(tenant)
            );
            Endpoints {
                auth: format!("{base}/authorize"),
                token: format!("{base}/token"),
                host: "localhost",
                scopes: &["offline_access", "User.Read", "Mail.ReadWrite", "Mail.Send"],
                extra: &[("prompt", "select_account")],
            }
        }
    }
}

pub struct Tokens {
    pub access: String,
    pub lasts: Duration,
    /// Providers may hand out a new one at any time.
    pub refresh: Option<String>,
}

impl From<BasicTokenResponse> for Tokens {
    fn from(answer: BasicTokenResponse) -> Self {
        Self {
            access: answer.access_token().secret().clone(),
            lasts: answer.expires_in().unwrap_or(Duration::from_secs(600)),
            refresh: answer.refresh_token().map(|token| token.secret().clone()),
        }
    }
}

fn http() -> Result<oauth2::reqwest::blocking::Client, MailError> {
    oauth2::reqwest::blocking::Client::builder()
        // Following a redirect could hand the key to somebody else.
        .redirect(oauth2::reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|_| MailError::Failed)
}

macro_rules! client {
    ($registration:expr, $endpoints:expr) => {{
        let client = BasicClient::new(ClientId::new($registration.client_id.clone()))
            .set_auth_uri(AuthUrl::new($endpoints.auth.clone()).map_err(|_| MailError::BadRegistration)?)
            .set_token_uri(TokenUrl::new($endpoints.token.clone()).map_err(|_| MailError::BadRegistration)?);
        match &$registration.client_secret {
            Some(secret) => client.set_client_secret(ClientSecret::new(secret.clone())),
            None => client,
        }
    }};
}

type Refused<E> = RequestTokenError<E, oauth2::StandardErrorResponse<BasicErrorResponseType>>;

fn explain<E: std::error::Error + 'static>(error: &Refused<E>) -> MailError {
    match error {
        RequestTokenError::ServerResponse(answer) => match answer.error() {
            BasicErrorResponseType::InvalidGrant => MailError::SignedOut,
            BasicErrorResponseType::InvalidClient | BasicErrorResponseType::UnauthorizedClient => {
                MailError::BadRegistration
            }
            other => {
                eprintln!("the sign-in was refused: {other}");
                MailError::Refused
            }
        },
        RequestTokenError::Request(_) => MailError::Offline,
        _ => MailError::Failed,
    }
}

/// Opens the browser and waits. `gave_up` is asked regularly.
pub fn sign_in(
    kind: Kind,
    registration: &Registration,
    open: impl FnOnce(&Url),
    gave_up: impl Fn() -> bool,
) -> Result<Tokens, MailError> {
    let ends = endpoints(kind, registration);
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|_| MailError::Failed)?;
    let port = listener.local_addr().map_err(|_| MailError::Failed)?.port();
    let back = RedirectUrl::new(format!("http://{}:{port}", ends.host)).map_err(|_| MailError::Failed)?;
    let client = client!(registration, ends).set_redirect_uri(back);
    let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
    let mut ask = client
        .authorize_url(CsrfToken::new_random)
        .add_scopes(ends.scopes.iter().map(|scope| Scope::new((*scope).into())))
        .set_pkce_challenge(challenge);
    for (name, value) in ends.extra {
        ask = ask.add_extra_param(*name, *value);
    }
    let (url, state) = ask.url();
    open(&url);
    let code = wait_for_code(&listener, state.secret(), gave_up)?;
    client
        .exchange_code(AuthorizationCode::new(code))
        .set_pkce_verifier(verifier)
        .request(&http()?)
        .map(Tokens::from)
        .map_err(|e| explain(&e))
}

pub fn renew(kind: Kind, registration: &Registration, refresh: &str) -> Result<Tokens, MailError> {
    let ends = endpoints(kind, registration);
    client!(registration, ends)
        .exchange_refresh_token(&RefreshToken::new(refresh.into()))
        .request(&http()?)
        .map(Tokens::from)
        .map_err(|e| explain(&e))
}

/// `None` means an unrelated request (favicon, wrong state), so keep waiting.
fn parse(target: &str, state: &str) -> Option<Result<String, MailError>> {
    let url = Url::parse("http://localhost").ok()?.join(target).ok()?;
    let get = |key: &str| url.query_pairs().find(|(k, _)| k == key).map(|(_, v)| v.into_owned());
    if get("state")? != state {
        return None;
    }
    match (get("code"), get("error")) {
        (Some(code), _) => Some(Ok(code)),
        (None, Some(error)) if error == "access_denied" => Some(Err(MailError::Cancelled)),
        (None, Some(_)) => Some(Err(MailError::Refused)),
        _ => None,
    }
}

fn answer(mut stream: TcpStream, state: &str) -> Option<Result<String, MailError>> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let mut line = String::new();
    // Browsers open spare connections that never send anything; skip those.
    BufReader::new(std::io::Read::take(&stream, 16 * 1024)).read_line(&mut line).ok()?;
    let found = line.split_whitespace().nth(1).and_then(|target| parse(target, state));
    let (status, body) = match &found {
        Some(Ok(_)) => ("200 OK", "Signed in. You can close this page and go back to Lamma."),
        Some(Err(_)) => ("200 OK", "The sign-in did not finish. Go back to Lamma to try again."),
        None => ("404 Not Found", ""),
    };
    // The answer matters more than whether the browser stayed to read the page.
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    found
}

fn wait_for_code(listener: &TcpListener, state: &str, gave_up: impl Fn() -> bool) -> Result<String, MailError> {
    listener.set_nonblocking(true).map_err(|_| MailError::Failed)?;
    let start = Instant::now();
    while start.elapsed() < PATIENCE && !gave_up() {
        match listener.accept() {
            Ok((stream, _)) => {
                if let Some(found) = answer(stream, state) {
                    return found;
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(150)),
            Err(_) => return Err(MailError::Failed),
        }
    }
    Err(MailError::Cancelled)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_the_answer_to_this_sign_in() {
        assert_eq!(parse("/?code=abc&state=s1", "s1"), Some(Ok("abc".into())));
        assert_eq!(parse("/?code=abc&state=other", "s1"), None);
        assert_eq!(parse("/?code=abc", "s1"), None);
        assert_eq!(parse("/favicon.ico", "s1"), None);
        assert_eq!(parse("/?error=access_denied&state=s1", "s1"), Some(Err(MailError::Cancelled)));
    }

    #[test]
    fn hears_the_browser_and_can_be_cancelled() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let to = listener.local_addr().unwrap();
        let browser = std::thread::spawn(move || {
            let mut stream = TcpStream::connect(to).unwrap();
            write!(stream, "GET /?code=abc&state=s1 HTTP/1.1\r\n\r\n").unwrap();
            std::io::read_to_string(stream).unwrap()
        });
        assert_eq!(wait_for_code(&listener, "s1", || false), Ok("abc".into()));
        assert!(browser.join().unwrap().contains("Signed in"));
        assert_eq!(wait_for_code(&listener, "s1", || true), Err(MailError::Cancelled));
    }

    #[test]
    fn checks_what_was_typed() {
        let typed = |client_id: &str, tenant: Option<&str>| Registration {
            client_id: client_id.into(),
            client_secret: Some("  ".into()),
            tenant: tenant.map(Into::into),
        };
        let tidy = typed(" 12-ab.apps.googleusercontent.com ", None).tidy().ok().unwrap();
        assert_eq!((tidy.client_id.as_str(), tidy.client_secret), ("12-ab.apps.googleusercontent.com", None));
        assert!(typed("", None).tidy().is_err());
        assert!(typed("abc", Some("evil.example/x?")).tidy().is_err(), "it becomes part of an address");
    }
}
