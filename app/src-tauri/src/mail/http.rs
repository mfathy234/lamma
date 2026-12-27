//! Calls to a mail service. Errors are logged without addresses, keys or mail.
use std::time::Duration;

use reqwest::{
    StatusCode,
    blocking::{Client, RequestBuilder, Response},
};
use serde::de::DeserializeOwned;
use tauri::Url;

use super::MailError;

/// One account's connection for one task.
pub struct Api {
    pub base: Url,
    pub token: String,
    pub http: Client,
}

/// One for everything, so connections to a service are used again.
pub fn client() -> Result<Client, MailError> {
    static CLIENT: std::sync::OnceLock<Option<Client>> = std::sync::OnceLock::new();
    CLIENT.get_or_init(|| build().ok()).clone().ok_or(MailError::Failed)
}

fn build() -> reqwest::Result<Client> {
    Client::builder()
        .timeout(Duration::from_secs(30))
        .connect_timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .build()
}

impl Api {
    /// An address under the service. Each part is escaped, so an id cannot lead elsewhere.
    pub fn url(&self, parts: &[&str], query: &[(&str, &str)]) -> Result<Url, MailError> {
        let mut url = self.base.clone();
        url.path_segments_mut().map_err(|()| MailError::Failed)?.pop_if_empty().extend(parts);
        if !query.is_empty() {
            url.query_pairs_mut().extend_pairs(query);
        }
        Ok(url)
    }

    pub fn send(&self, request: RequestBuilder) -> Result<Response, MailError> {
        let answer = request.bearer_auth(&self.token).send().map_err(|e| {
            eprintln!("a mail service could not be reached: {}", e.without_url());
            MailError::Offline
        })?;
        match answer.status() {
            status if status.is_success() => Ok(answer),
            StatusCode::UNAUTHORIZED => Err(MailError::SignedOut),
            StatusCode::TOO_MANY_REQUESTS => Err(MailError::Limited),
            StatusCode::NOT_FOUND => Err(MailError::Gone),
            status => {
                eprintln!("a mail service answered {status}");
                Err(if status == StatusCode::FORBIDDEN { MailError::Refused } else { MailError::Failed })
            }
        }
    }

    pub fn get<T: DeserializeOwned>(&self, url: Url) -> Result<T, MailError> {
        self.send(self.http.get(url))?.json().map_err(|_| MailError::Failed)
    }

    pub fn post(&self, url: Url, body: &serde_json::Value) -> Result<Response, MailError> {
        self.send(self.http.post(url).json(body))
    }

    /// Like `post` for something that must not happen twice: without an answer nobody knows
    /// whether it did.
    pub fn post_once(&self, url: Url, body: &serde_json::Value) -> Result<(), MailError> {
        match self.post(url, body) {
            Ok(_) => Ok(()),
            Err(MailError::Offline) => Err(MailError::Unsure),
            Err(e) => Err(e),
        }
    }
}

#[cfg(test)]
pub mod fake {
    use std::{
        io::{BufRead, BufReader, Read, Write},
        net::TcpListener,
        sync::{Arc, Mutex},
    };

    use super::*;

    type Seen = Arc<Mutex<Vec<(String, String)>>>;

    /// A service that answers by the start of "METHOD /path?query", and remembers what was asked.
    pub fn service(answers: Vec<(&'static str, u16, String)>) -> (Api, Seen) {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let base = Url::parse(&format!("http://{}/v1/", listener.local_addr().unwrap())).unwrap();
        let seen = Seen::default();
        let log = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let mut stream = stream.unwrap();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let (mut first, mut length) = (String::new(), 0);
                reader.read_line(&mut first).unwrap();
                loop {
                    let mut line = String::new();
                    reader.read_line(&mut line).unwrap();
                    if let Some(size) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                        length = size.trim().parse().unwrap();
                    }
                    if line.trim().is_empty() {
                        break;
                    }
                }
                let mut body = vec![0; length];
                reader.read_exact(&mut body).unwrap();
                let asked = first.trim_end().trim_end_matches(" HTTP/1.1").to_owned();
                let (status, text) = answers
                    .iter()
                    .find(|(start, ..)| asked.starts_with(start))
                    .map_or((404, String::new()), |(_, status, text)| (*status, text.clone()));
                log.lock().unwrap().push((asked, String::from_utf8(body).unwrap()));
                write!(
                    stream,
                    "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}",
                    text.len()
                )
                .unwrap();
            }
        });
        (Api { base, token: "key".into(), http: client().unwrap() }, seen)
    }
}
