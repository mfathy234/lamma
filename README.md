<p align="center">
  <img src="site/favicon.svg" width="96" height="96" alt="Lamma logo: chat bubbles gathered together">
</p>

<h1 align="center">Lamma · لمّة</h1>

<p align="center"><strong>All your chats and mail in one calm window.</strong></p>

<p align="center"><a href="https://lamma-desktop.pages.dev/">Website</a> · <a href="https://github.com/mfathy234/lamma/releases/latest">Download for Windows</a></p>

<p align="center">
  <img src="site/assets/home.webp" alt="Lamma's Home, listing the apps with unread messages">
</p>

*Lamma* is Egyptian Arabic for everyone gathered in one place. It is a small Windows app, written in Rust with [Tauri](https://tauri.app), that opens the official websites of your chat and mail apps side by side and tells you who needs you.

## What it does

- **Apps:** WhatsApp, Messenger, Instagram, Discord, Teams, Google Meet, Telegram, Gmail, Outlook, Yahoo, iCloud and Proton. Signal and Slack open their own Windows apps. Up to nine accounts for each.
- **Home:** unread numbers from every chat app, the busiest first.
- **Dock:** drag the apps into your own order (or Alt+Up and Alt+Down), choose the icon size, hide it with Ctrl+B.
- **Look:** fourteen themes in light and dark, ten icon styles, 17 English and 8 Arabic fonts. The colours also reach into most of the websites, and each app can have its own theme or keep its original look.
- **Lamma mail (optional):** Gmail and Outlook in one inbox through their official APIs. See [how to connect](docs/mail-setup.md).
- **Notifications:** per app, with quiet hours, snooze, and a pause while an app captures your screen.
- **Lock:** Windows Hello or a PIN.
- **Memory:** one shared browser engine, and apps you choose can sleep.
- English and Arabic, right to left included.

## Privacy

Lamma has no server, no account and no tracking. You sign in on the official websites. Lamma does not read chat pages or act in them; it sees what a browser window knows about a page (address, title, sound, notifications) and adds a stylesheet for the colours, which you can turn off. With Lamma mail, messages stay in memory and only a key encrypted by Windows is written to disk.

## Install

Download the installer from [Releases](https://github.com/mfathy234/lamma/releases/latest). It is not code signed, so SmartScreen may warn: choose **More info**, then **Run anyway**. Windows 10 or 11, x64.

This is an early version, and a change on one of the websites can break a colour or a layout. Lamma asks GitHub for a newer version when it starts and once a day (you can switch that off), and installs one only when you say so.

## Build it yourself

You need Rust, Node.js 24 and the Visual Studio C++ build tools.

```bash
cd app
npm ci
npm run tauri dev      # run it
npm test               # interface tests
npm run tauri build    # make the installer
```

The Rust tests run with `cargo test` in `app/src-tauri`. The website is in `site/`; change it in `site-tools/build.mjs` and run `node site-tools/build.mjs`.

## Licence

[MIT](LICENSE). Third-party parts are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Lamma is an independent project, not made or endorsed by any of the services named here; their names and logos belong to their owners.
