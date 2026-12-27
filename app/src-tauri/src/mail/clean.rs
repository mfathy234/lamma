//! Makes a mail's HTML safe to show: no scripts, forms or hidden frames, and no pictures from
//! the internet until the person asks, because loading one tells the sender it was read.
use std::{
    borrow::Cow,
    collections::HashSet,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
};

const LOOKS: [&str; 26] = [
    "color", "background-color", "font-family", "font-size", "font-weight", "font-style", "line-height", "text-align",
    "text-decoration", "text-transform", "vertical-align", "width", "max-width", "height", "padding", "padding-top",
    "padding-bottom", "padding-left", "padding-right", "margin", "margin-top", "margin-bottom", "border",
    "border-radius", "border-collapse", "display",
];
const ATTRIBUTES: [&str; 12] = [
    "style", "align", "valign", "bgcolor", "width", "height", "border", "cellpadding", "cellspacing", "color", "dir",
    "lang",
];

pub struct Clean {
    pub html: String,
    /// Whether pictures were left out.
    pub blocked: bool,
}

fn is_web(url: &str) -> bool {
    let url = url.trim_start().to_ascii_lowercase();
    url.starts_with("https:") || url.starts_with("http:")
}

pub fn clean(html: &str, pictures: bool) -> Clean {
    let blocked = Arc::new(AtomicBool::new(false));
    let found = blocked.clone();
    let html = ammonia::Builder::default()
        .add_tags(["font", "center"])
        .add_generic_attributes(ATTRIBUTES)
        .url_schemes(HashSet::from(["http", "https", "data"]))
        .url_relative(ammonia::UrlRelative::Deny)
        .filter_style_properties(HashSet::from(LOOKS))
        .set_tag_attribute_value("a", "target", "_blank")
        .attribute_filter(move |tag, name, value| match (tag, name) {
            ("img", "src") if value.starts_with("data:image/") => Some(Cow::from(value)),
            ("img", "src") if is_web(value) => {
                if !pictures {
                    found.store(true, Ordering::Relaxed);
                }
                pictures.then(|| Cow::from(value))
            }
            (_, "src") => None,
            (_, "href" | "cite") => is_web(value).then(|| Cow::from(value)),
            _ => Some(Cow::from(value)),
        })
        .clean(html)
        .to_string();
    Clean { html, blocked: blocked.load(Ordering::Relaxed) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_everything_that_acts() {
        let nasty = r#"<script>x()</script><p onclick="x()">Hi</p><iframe src="https://a.b"></iframe>
            <form action="https://a.b"><input name="password"></form><style>@import "https://a.b"</style>
            <a href="javascript:x()">one</a><a href="data:text/html,x">two</a><meta http-equiv="refresh" content="0">
            <svg><script>x()</script></svg><object data="https://a.b"></object><base href="https://a.b">"#;
        let safe = clean(nasty, true).html;
        for part in ["script", "onclick", "iframe", "form", "input", "@import", "javascript", "data:", "meta", "object", "base"] {
            assert!(!safe.contains(part), "{part} is still in {safe}");
        }
        assert!(safe.contains("<p>Hi</p>"));
    }

    #[test]
    fn loads_no_picture_unasked() {
        let mail = r#"<img src="https://spy.example/pixel.gif"><p style="color: red; background-image: url(https://spy.example/2)">x</p>"#;
        let safe = clean(mail, false);
        assert!(safe.blocked && !safe.html.contains("spy.example"), "{}", safe.html);
        let shown = clean(mail, true);
        assert!(!shown.blocked && shown.html.contains("pixel.gif") && !shown.html.contains("example/2"));
        assert!(!clean(r#"<img src="data:image/png;base64,AA==">"#, false).blocked);
    }

    #[test]
    fn opens_links_outside() {
        let safe = clean(r#"<a href="https://a.example/x">x</a>"#, false).html;
        assert!(safe.contains(r#"target="_blank""#) && safe.contains("noopener"), "{safe}");
    }
}
