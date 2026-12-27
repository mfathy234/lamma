//! Outlook, personal and work, through Microsoft Graph.
use mail_parser::DateTime;
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::Url;

use super::{
    Action, Attachment, Content, Draft, File, Folder, MailError, Page, Peek, Person, Summary, clean, http::Api,
};

pub const BASE: &str = "https://graph.microsoft.com/v1.0/me/";
const FIELDS: &str = "id,subject,from,toRecipients,receivedDateTime,isRead,bodyPreview";
const FULL: &str = "id,subject,from,toRecipients,ccRecipients,replyTo,receivedDateTime,isRead,bodyPreview,body,hasAttachments";
const PAGE: &str = "25";

#[derive(Default, Deserialize)]
struct Email {
    name: Option<String>,
    address: Option<String>,
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Recipient {
    #[serde(default)]
    email_address: Email,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Body {
    content_type: String,
    content: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Message {
    id: String,
    subject: Option<String>,
    from: Option<Recipient>,
    #[serde(default)]
    to_recipients: Vec<Recipient>,
    #[serde(default)]
    cc_recipients: Vec<Recipient>,
    #[serde(default)]
    reply_to: Vec<Recipient>,
    received_date_time: Option<String>,
    #[serde(default)]
    is_read: bool,
    body_preview: Option<String>,
    body: Option<Body>,
    #[serde(default)]
    has_attachments: bool,
}

#[derive(Deserialize)]
struct List<T> {
    value: Vec<T>,
    #[serde(rename = "@odata.nextLink")]
    next: Option<String>,
}

#[derive(Deserialize)]
struct Listed {
    id: String,
    name: Option<String>,
    #[serde(default)]
    size: u64,
}

fn person(one: &Recipient) -> Person {
    let address = one.email_address.address.clone().unwrap_or_default();
    Person { name: one.email_address.name.clone().filter(|n| !n.is_empty()).unwrap_or_else(|| address.clone()), address }
}

fn summary(message: &Message) -> Summary {
    let at = message.received_date_time.as_deref().and_then(DateTime::parse_rfc3339);
    Summary {
        id: message.id.clone(),
        from: message.from.as_ref().map(person).unwrap_or_default(),
        to: message.to_recipients.iter().map(person).collect(),
        subject: message.subject.clone().unwrap_or_default(),
        snippet: message.body_preview.clone().unwrap_or_default(),
        at: at.map_or(0, |at| at.to_timestamp() * 1000),
        unread: !message.is_read,
    }
}

pub fn address(api: &Api) -> Result<String, MailError> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Me {
        mail: Option<String>,
        user_principal_name: String,
    }
    let me: Me = api.get(api.url(&[], &[("$select", "mail,userPrincipalName")])?)?;
    Ok(me.mail.unwrap_or(me.user_principal_name))
}

pub fn list(api: &Api, folder: Folder, search: &str, cursor: Option<&str>) -> Result<Page, MailError> {
    let url = if let Some(cursor) = cursor {
        // The next page is a whole address; the key may only ever go to Microsoft.
        let next = Url::parse(cursor).map_err(|_| MailError::Failed)?;
        if next.origin() != api.base.origin() {
            return Err(MailError::Failed);
        }
        next
    } else if search.is_empty() {
        let name = match folder {
            Folder::Inbox => "inbox",
            Folder::Sent => "sentitems",
            Folder::Trash => "deleteditems",
        };
        let query = [("$top", PAGE), ("$select", FIELDS), ("$orderby", "receivedDateTime desc")];
        api.url(&["mailFolders", name, "messages"], &query)?
    } else {
        let words = format!("\"{}\"", search.replace(['"', '\\'], " "));
        api.url(&["messages"], &[("$top", PAGE), ("$select", FIELDS), ("$search", &words)])?
    };
    let list: List<Message> = api.get(url)?;
    Ok(Page { items: list.value.iter().map(summary).collect(), next: list.next })
}

pub fn peek(api: &Api) -> Result<Peek, MailError> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Inbox {
        #[serde(default)]
        unread_item_count: u32,
    }
    let inbox: Inbox = api.get(api.url(&["mailFolders", "inbox"], &[("$select", "unreadItemCount")])?)?;
    if inbox.unread_item_count == 0 {
        return Ok(Peek::default());
    }
    let query = [("$top", "5"), ("$select", FIELDS), ("$orderby", "receivedDateTime desc")];
    let list: List<Message> = api.get(api.url(&["mailFolders", "inbox", "messages"], &query)?)?;
    let latest = list.value.iter().map(summary).filter(|mail| mail.unread).collect();
    Ok(Peek { unread: inbox.unread_item_count, latest })
}

pub fn read(api: &Api, id: &str, pictures: bool) -> Result<Content, MailError> {
    let message: Message = api.get(api.url(&["messages", id], &[("$select", FULL)])?)?;
    let attachments = if message.has_attachments {
        let query = [("$select", "id,name,size")];
        let list: List<Listed> = api.get(api.url(&["messages", id, "attachments"], &query)?)?;
        let file = |one: Listed| Attachment { id: one.id, name: one.name.unwrap_or("attachment".into()), size: one.size };
        list.value.into_iter().map(file).collect()
    } else {
        vec![]
    };
    let body = message.body.as_ref();
    let is_html = body.is_some_and(|body| body.content_type.eq_ignore_ascii_case("html"));
    let content = body.map(|body| body.content.as_str()).unwrap_or_default();
    let html = is_html.then(|| clean::clean(content, pictures));
    Ok(Content {
        summary: summary(&message),
        cc: message.cc_recipients.iter().map(person).collect(),
        reply_to: message.reply_to.iter().map(person).collect(),
        text: if is_html { String::new() } else { content.to_owned() },
        blocked: html.as_ref().is_some_and(|html| html.blocked),
        html: html.map(|html| html.html),
        attachments,
    })
}

pub fn attachment(api: &Api, id: &str, attachment: &str) -> Result<File, MailError> {
    let place = ["messages", id, "attachments", attachment];
    let file: Listed = api.get(api.url(&place, &[("$select", "id,name,size")])?)?;
    let url = api.url(&["messages", id, "attachments", attachment, "$value"], &[])?;
    let bytes = api.send(api.http.get(url))?.bytes().map_err(|_| MailError::Offline)?;
    Ok(File { name: file.name.unwrap_or("attachment".into()), bytes: bytes.into() })
}

pub fn act(api: &Api, id: &str, action: Action) -> Result<(), MailError> {
    let mark = |read: bool| {
        let url = api.url(&["messages", id], &[])?;
        api.send(api.http.patch(url).json(&json!({ "isRead": read }))).map(drop)
    };
    let move_to = |folder: &str| {
        api.post(api.url(&["messages", id, "move"], &[])?, &json!({ "destinationId": folder })).map(drop)
    };
    match action {
        Action::Read => mark(true),
        Action::Unread => mark(false),
        Action::Archive => move_to("archive"),
        Action::Trash => move_to("deleteditems"),
    }
}

pub fn send(api: &Api, draft: &Draft) -> Result<(), MailError> {
    let to = |people: &[Person]| -> Vec<Value> {
        people.iter().map(|one| json!({ "emailAddress": { "address": one.address } })).collect()
    };
    let message = json!({
        "subject": draft.subject,
        "body": { "contentType": "Text", "content": draft.text },
        "toRecipients": to(&draft.to),
        "ccRecipients": to(&draft.cc),
    });
    let Some(id) = &draft.reply_to else {
        return api.post_once(api.url(&["sendMail"], &[])?, &json!({ "message": message }));
    };
    // Outlook makes the draft, so it stays in the conversation; ours then replaces what it filled
    // in, so the mail goes exactly to the people shown.
    let answer: Listed =
        api.post(api.url(&["messages", id, "createReply"], &[])?, &json!({}))?.json().map_err(|_| MailError::Failed)?;
    let place = api.url(&["messages", &answer.id], &[])?;
    if let Err(e) = api.send(api.http.patch(place.clone()).json(&message)) {
        if api.send(api.http.delete(place)).is_err() {
            eprintln!("an unsent answer stays in the drafts");
        }
        return Err(e);
    }
    api.post_once(api.url(&["messages", &answer.id, "send"], &[])?, &json!({}))
}

#[cfg(test)]
mod tests {
    use super::{super::http::fake::service, *};

    const MAIL: &str = r#"{"id":"a=","subject":"Hi","from":{"emailAddress":{"name":"Mona","address":"m@a.example"}},
        "toRecipients":[],"receivedDateTime":"2026-12-27T12:00:00Z","isRead":false,"bodyPreview":"x","hasAttachments":true,
        "body":{"contentType":"html","content":"<p>Hi</p><script>x</script>"}}"#;

    #[test]
    fn lists_and_follows_pages_only_at_microsoft() {
        let (api, seen) = service(vec![("GET /v1/mailFolders/inbox/messages", 200, format!(r#"{{"value":[{MAIL}]}}"#))]);
        let page = list(&api, Folder::Inbox, "", None).unwrap();
        assert_eq!((page.items[0].from.name.as_str(), page.items[0].unread), ("Mona", true));
        assert_eq!(page.items[0].at, 1_798_372_800_000);
        assert_eq!(list(&api, Folder::Inbox, "", Some("https://evil.example/x")).err(), Some(MailError::Failed));
        assert_eq!(seen.lock().unwrap().len(), 1, "the key went nowhere else");
    }

    #[test]
    fn a_search_cannot_leave_its_quotes() {
        let (api, seen) = service(vec![("GET /v1/messages?", 200, r#"{"value":[]}"#.into())]);
        list(&api, Folder::Inbox, "a\" OR \"b", None).unwrap();
        assert!(seen.lock().unwrap()[0].0.contains("search=%22a++OR++b%22"), "{:?}", seen.lock().unwrap());
    }

    #[test]
    fn opens_a_mail_with_its_files() {
        let (api, _) = service(vec![
            ("GET /v1/messages/a=/attachments/f/$value", 200, "PDF".into()),
            ("GET /v1/messages/a=/attachments/f", 200, r#"{"id":"f","name":"a.pdf","size":3}"#.into()),
            ("GET /v1/messages/a=/attachments", 200, r#"{"value":[{"id":"f","name":"a.pdf","size":3}]}"#.into()),
            ("GET /v1/messages/a=", 200, MAIL.into()),
        ]);
        let content = read(&api, "a=", false).unwrap();
        assert_eq!(content.html.as_deref(), Some("<p>Hi</p>"));
        assert_eq!(content.attachments[0].name, "a.pdf");
        let file = attachment(&api, "a=", "f").unwrap();
        assert_eq!((file.name.as_str(), file.bytes.as_slice()), ("a.pdf", b"PDF".as_slice()));
    }

    #[test]
    fn sends_answers_and_sorts() {
        let (api, seen) = service(vec![
            ("POST /v1/messages/a/createReply", 201, r#"{"id":"d"}"#.into()),
            ("POST", 202, String::new()),
            ("PATCH", 200, "{}".into()),
        ]);
        let to = vec![Person { name: String::new(), address: "a@b.example".into() }];
        let draft = Draft { to, cc: vec![], subject: "S".into(), text: "T".into(), reply_to: None };
        send(&api, &draft).unwrap();
        send(&api, &Draft { reply_to: Some("a".into()), ..draft }).unwrap();
        act(&api, "a", Action::Archive).unwrap();
        act(&api, "a", Action::Read).unwrap();
        let seen = seen.lock().unwrap();
        let asked: Vec<_> = seen.iter().map(|(asked, _)| asked.as_str()).collect();
        assert_eq!(asked, [
            "POST /v1/sendMail",
            "POST /v1/messages/a/createReply",
            "PATCH /v1/messages/d",
            "POST /v1/messages/d/send",
            "POST /v1/messages/a/move",
            "PATCH /v1/messages/a",
        ]);
        assert!(seen[0].1.contains("a@b.example") && seen[2].1.contains("a@b.example") && seen[4].1.contains("archive"));
    }
}
