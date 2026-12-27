//! Gmail through its official API.
use base64::{Engine, alphabet::URL_SAFE, engine::{DecodePaddingMode, GeneralPurpose, GeneralPurposeConfig}};
use mail_builder::{MessageBuilder, headers::address::Address};
use mail_parser::MessageParser;
use serde::Deserialize;
use serde_json::json;

use super::{
    Action, Attachment, Content, Draft, File, Folder, MailError, Page, Peek, Person, Summary, clean, http::Api,
};

pub const BASE: &str = "https://gmail.googleapis.com/gmail/v1/users/me/";
const PAGE: &str = "25";
/// Gmail lists only ids, so each message takes a call of its own; this many at once.
const AT_ONCE: usize = 9;
const HEADERS: [(&str, &str); 5] = [
    ("format", "metadata"),
    ("metadataHeaders", "From"),
    ("metadataHeaders", "To"),
    ("metadataHeaders", "Subject"),
    ("fields", "id,labelIds,snippet,internalDate,payload/headers"),
];
const BASE64: GeneralPurpose = GeneralPurpose::new(
    &URL_SAFE,
    GeneralPurposeConfig::new().with_encode_padding(false).with_decode_padding_mode(DecodePaddingMode::Indifferent),
);

#[derive(Deserialize)]
struct Listed {
    id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct List {
    #[serde(default)]
    messages: Vec<Listed>,
    next_page_token: Option<String>,
}

#[derive(Deserialize)]
struct Header {
    name: String,
    value: String,
}

#[derive(Default, Deserialize)]
struct Payload {
    #[serde(default)]
    headers: Vec<Header>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Message {
    id: String,
    #[serde(default)]
    thread_id: String,
    #[serde(default)]
    label_ids: Vec<String>,
    #[serde(default)]
    snippet: String,
    internal_date: Option<String>,
    #[serde(default)]
    payload: Payload,
    raw: Option<String>,
}

/// The snippet comes escaped for HTML, but is shown as text.
fn unescape(text: &str) -> String {
    text.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")
}

fn people(list: Option<mail_parser::AddressList<'_>>) -> Vec<Person> {
    list.into_iter()
        .flat_map(|list| list.mailboxes().collect::<Vec<_>>())
        .filter_map(|one| {
            let address = one.address()?.to_owned();
            Some(Person { name: one.name().unwrap_or(&address).to_owned(), address })
        })
        .collect()
}

fn summary(message: &Message, parsed: &mail_parser::Message<'_>) -> Summary {
    Summary {
        id: message.id.clone(),
        from: people(parsed.from()).into_iter().next().unwrap_or_default(),
        to: people(parsed.to()),
        subject: parsed.subject().unwrap_or_default().to_owned(),
        snippet: unescape(&message.snippet),
        at: message.internal_date.as_deref().and_then(|ms| ms.parse().ok()).unwrap_or_default(),
        unread: message.label_ids.iter().any(|label| label == "UNREAD"),
    }
}

/// Puts the few headers we asked for back into a mail, so one parser reads them all.
fn from_headers(message: &Message) -> Result<Summary, MailError> {
    let lines: String =
        message.payload.headers.iter().map(|h| format!("{}: {}\r\n", h.name, h.value)).chain(["\r\n".into()]).collect();
    let parsed = MessageParser::new().parse(lines.as_bytes()).ok_or(MailError::Failed)?;
    Ok(summary(message, &parsed))
}

fn summaries(api: &Api, ids: &[Listed]) -> Result<Vec<Summary>, MailError> {
    let one = |id: &str| {
        let message: Message = api.get(api.url(&["messages", id], &HEADERS)?)?;
        from_headers(&message)
    };
    let mut all = Vec::with_capacity(ids.len());
    for some in ids.chunks(AT_ONCE) {
        let found = std::thread::scope(|scope| {
            let tasks: Vec<_> = some.iter().map(|listed| scope.spawn(|| one(&listed.id))).collect();
            tasks.into_iter().map(|task| task.join().unwrap_or(Err(MailError::Failed))).collect::<Vec<_>>()
        });
        for item in found {
            match item {
                Ok(item) => all.push(item),
                // Deleted elsewhere in the meantime.
                Err(MailError::Gone) => {}
                Err(e) => return Err(e),
            }
        }
    }
    Ok(all)
}

pub fn address(api: &Api) -> Result<String, MailError> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Profile {
        email_address: String,
    }
    api.get::<Profile>(api.url(&["profile"], &[])?).map(|profile| profile.email_address)
}

pub fn list(api: &Api, folder: Folder, search: &str, cursor: Option<&str>) -> Result<Page, MailError> {
    let label = match folder {
        Folder::Inbox => "INBOX",
        Folder::Sent => "SENT",
        Folder::Trash => "TRASH",
    };
    // A search looks everywhere.
    let mut query = vec![("maxResults", PAGE), if search.is_empty() { ("labelIds", label) } else { ("q", search) }];
    query.extend(cursor.map(|cursor| ("pageToken", cursor)));
    let list: List = api.get(api.url(&["messages"], &query)?)?;
    Ok(Page { items: summaries(api, &list.messages)?, next: list.next_page_token })
}

/// `known` are the mails of the last look; only others are asked for again.
pub fn peek(api: &Api, known: &[Summary]) -> Result<Peek, MailError> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Label {
        #[serde(default)]
        messages_unread: u32,
    }
    let label: Label = api.get(api.url(&["labels", "INBOX"], &[])?)?;
    if label.messages_unread == 0 {
        return Ok(Peek::default());
    }
    let query = [("maxResults", "5"), ("labelIds", "INBOX"), ("labelIds", "UNREAD")];
    let list: List = api.get(api.url(&["messages"], &query)?)?;
    let is_known = |one: &Listed| known.iter().any(|mail| mail.id == one.id);
    let (old, new): (Vec<_>, Vec<_>) = list.messages.into_iter().partition(is_known);
    let kept = known.iter().filter(|mail| old.iter().any(|one| one.id == mail.id)).cloned();
    Ok(Peek { unread: label.messages_unread, latest: summaries(api, &new)?.into_iter().chain(kept).collect() })
}

fn whole(api: &Api, id: &str) -> Result<(Message, Vec<u8>), MailError> {
    let message: Message = api.get(api.url(&["messages", id], &[("format", "raw")])?)?;
    let raw = BASE64.decode(message.raw.as_deref().unwrap_or_default()).map_err(|_| MailError::Failed)?;
    Ok((message, raw))
}

pub fn read(api: &Api, id: &str, pictures: bool) -> Result<Content, MailError> {
    let (message, raw) = whole(api, id)?;
    let parsed = MessageParser::new().parse(&raw).ok_or(MailError::Failed)?;
    let html = parsed
        .html_body()
        .find(|part| matches!(part.kind(), mail_parser::PartKind::Html))
        .and_then(|part| part.html_utf8())
        .map(|html| clean::clean(&html, pictures));
    let files = parsed.attachments().enumerate().map(|(index, part)| Attachment {
        id: index.to_string(),
        name: part.attachment_name().unwrap_or("attachment").to_owned(),
        size: part.decoded_len() as u64,
    });
    Ok(Content {
        cc: people(parsed.cc()),
        reply_to: people(parsed.reply_to()),
        text: parsed.body_text(0).unwrap_or_default().into_owned(),
        blocked: html.as_ref().is_some_and(|html| html.blocked),
        html: html.map(|html| html.html),
        attachments: files.collect(),
        summary: summary(&message, &parsed),
    })
}

pub fn attachment(api: &Api, id: &str, attachment: &str) -> Result<File, MailError> {
    let index: usize = attachment.parse().map_err(|_| MailError::Gone)?;
    let (_, raw) = whole(api, id)?;
    let parsed = MessageParser::new().parse(&raw).ok_or(MailError::Failed)?;
    let part = parsed.attachments().nth(index).ok_or(MailError::Gone)?;
    Ok(File { name: part.attachment_name().unwrap_or("attachment").to_owned(), bytes: part.decoded().into_owned() })
}

pub fn act(api: &Api, id: &str, action: Action) -> Result<(), MailError> {
    let change = match action {
        Action::Trash => return api.post(api.url(&["messages", id, "trash"], &[])?, &json!({})).map(drop),
        Action::Read => json!({ "removeLabelIds": ["UNREAD"] }),
        Action::Unread => json!({ "addLabelIds": ["UNREAD"] }),
        Action::Archive => json!({ "removeLabelIds": ["INBOX"] }),
    };
    api.post(api.url(&["messages", id, "modify"], &[])?, &change).map(drop)
}

fn addresses(people: &[Person]) -> Address<'_> {
    Address::new_list(people.iter().map(|one| one.address.as_str().into()).collect())
}

pub fn send(api: &Api, from: &str, draft: &Draft) -> Result<(), MailError> {
    let mut mail =
        MessageBuilder::new().from(from).to(addresses(&draft.to)).subject(&*draft.subject).text_body(&*draft.text);
    if !draft.cc.is_empty() {
        mail = mail.cc(addresses(&draft.cc));
    }
    let mut body = json!({});
    if let Some(id) = &draft.reply_to {
        let query = [("format", "metadata"), ("metadataHeaders", "Message-ID"), ("metadataHeaders", "References")];
        let message: Message = api.get(api.url(&["messages", id], &query)?)?;
        let ids: Vec<String> = ["References", "Message-ID"]
            .iter()
            .filter_map(|name| message.payload.headers.iter().find(|h| h.name.eq_ignore_ascii_case(name)))
            .flat_map(|header| header.value.split_whitespace())
            .map(|id| id.trim_matches(['<', '>']).to_owned())
            .collect();
        if let Some(last) = ids.last() {
            mail = mail.in_reply_to(last.clone()).references(ids);
        }
        body = json!({ "threadId": message.thread_id });
    }
    let raw = mail.write_to_vec().map_err(|_| MailError::Failed)?;
    body["raw"] = BASE64.encode(raw).into();
    api.post_once(api.url(&["messages", "send"], &[])?, &body)
}

#[cfg(test)]
mod tests {
    use super::{super::http::fake::service, *};

    const META: &str = r#"{"id":"m1","threadId":"t1","labelIds":["INBOX","UNREAD"],"snippet":"It&#39;s &lt;here&gt;",
        "internalDate":"1766840000000","payload":{"headers":[{"name":"From","value":"=?utf-8?B?2YXYsdi52Yo=?= <m@a.example>"},
        {"name":"To","value":"me@b.example"},{"name":"Subject","value":"Hello"},{"name":"Message-ID","value":"<two@a>"},
        {"name":"References","value":"<one@a>"}]}}"#;

    #[test]
    fn lists_the_inbox() {
        let (api, seen) = service(vec![
            ("GET /v1/messages?", 200, r#"{"messages":[{"id":"m1"},{"id":"gone"}],"nextPageToken":"n"}"#.into()),
            ("GET /v1/messages/m1", 200, META.into()),
        ]);
        let page = list(&api, Folder::Inbox, "", None).unwrap();
        assert_eq!((page.items.len(), page.next.as_deref()), (1, Some("n")));
        let item = &page.items[0];
        assert_eq!((item.from.name.as_str(), item.from.address.as_str()), ("مرعي", "m@a.example"));
        assert_eq!((item.snippet.as_str(), item.at, item.unread), ("It's <here>", 1_766_840_000_000, true));
        assert!(seen.lock().unwrap()[0].0.contains("labelIds=INBOX"));
    }

    #[test]
    fn asks_only_for_mails_it_does_not_know() {
        let (api, seen) = service(vec![
            ("GET /v1/labels/INBOX", 200, r#"{"messagesUnread":2}"#.into()),
            ("GET /v1/messages?", 200, r#"{"messages":[{"id":"m1"}]}"#.into()),
            ("GET /v1/messages/m1", 200, META.into()),
        ]);
        let first = peek(&api, &[]).unwrap();
        let second = peek(&api, &first.latest).unwrap();
        assert_eq!((second.unread, second.latest[0].id.as_str()), (2, "m1"));
        assert_eq!(seen.lock().unwrap().len(), 5, "three calls, then two");
    }

    #[test]
    fn opens_a_mail_safely_and_saves_its_file() {
        let mail = "From: a@b.example\r\nReply-To: Desk <desk@b.example>\r\nSubject: Hi\r\nContent-Type: multipart/mixed; boundary=x\r\n\r\n--x\r\nContent-Type: text/html; charset=windows-1256\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<p>=E3=D1</p><script>x</script><img src=3D\"https://spy.example/p\">\r\n--x\r\nContent-Type: application/pdf; name=a.pdf\r\nContent-Disposition: attachment; filename=a.pdf\r\n\r\nPDF\r\n--x--\r\n";
        let answer = json!({ "id": "m1", "raw": BASE64.encode(mail), "internalDate": "5" }).to_string();
        let (api, _) = service(vec![("GET /v1/messages/m1", 200, answer)]);
        let content = read(&api, "m1", false).unwrap();
        let html = content.html.unwrap();
        assert!(html.contains("<p>مر</p>") && !html.contains("script") && !html.contains("spy"), "{html}");
        assert!(content.blocked);
        assert_eq!(content.reply_to[0].address, "desk@b.example");
        assert_eq!(content.attachments[0].name, "a.pdf");
        assert_eq!(attachment(&api, "m1", "0").unwrap().bytes, b"PDF");
        assert_eq!(attachment(&api, "m1", "7").err(), Some(MailError::Gone));
    }

    #[test]
    fn answers_in_the_same_conversation() {
        let (api, seen) = service(vec![
            ("GET /v1/messages/m1", 200, META.into()),
            ("POST /v1/messages/send", 200, "{}".into()),
        ]);
        let to = vec![Person { name: String::new(), address: "a@b.example".into() }];
        let draft = Draft { to, cc: vec![], subject: "Re: مرحبا".into(), text: "أهلا".into(), reply_to: Some("m1".into()) };
        send(&api, "me@b.example", &draft).unwrap();
        let sent: serde_json::Value = serde_json::from_str(&seen.lock().unwrap()[1].1).unwrap();
        assert_eq!(sent["threadId"], "t1");
        let raw = BASE64.decode(sent["raw"].as_str().unwrap()).unwrap();
        let mail = MessageParser::new().parse(&raw).unwrap();
        assert_eq!((mail.subject(), mail.body_text(0).unwrap().trim()), (Some("Re: مرحبا"), "أهلا"));
        let text = String::from_utf8(raw).unwrap();
        assert!(text.contains("In-Reply-To: <two@a>") && text.contains("<one@a>"), "{text}");
    }

    #[test]
    fn an_id_cannot_reach_another_address() {
        let (api, seen) = service(vec![("POST /v1/messages", 200, "{}".into())]);
        act(&api, "../../x?y", Action::Trash).unwrap();
        assert_eq!(seen.lock().unwrap()[0].0, "POST /v1/messages/..%2F..%2Fx%3Fy/trash");
    }

    #[test]
    fn says_what_went_wrong() {
        for (status, error) in
            [(401, MailError::SignedOut), (403, MailError::Refused), (429, MailError::Limited), (500, MailError::Failed)]
        {
            let (api, _) = service(vec![("GET", status, "{}".into())]);
            assert_eq!(address(&api).err(), Some(error));
        }
    }
}
