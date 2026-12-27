// Writes site/index.html (English) and site/ar/index.html (Arabic) from this one source.
// Run: node site-tools/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://lamma-desktop.pages.dev/';
const REPO = 'https://github.com/mfathy234/lamma';
const root = new URL('../site/', import.meta.url);
const logos = readFileSync(new URL('../app/src/ui/logos.ts', import.meta.url), 'utf8');
const logo = (id) => logos.match(new RegExp(`^\\s+${id}: "([^"]+)"`, 'm'))[1];

const MARKS = [
  ['whatsapp', 'WhatsApp', '#25d366'], ['messenger', 'Messenger', '#3b8bff'], ['instagram', 'Instagram', '#e4527f'],
  ['telegram', 'Telegram', '#37aee2'], ['discord', 'Discord', '#7c87f5'], ['teams', 'Teams', '#8b92ee'], ['meet', 'Google Meet', '#22b573'],
  ['gmail', 'Gmail', '#ee6a5c'], ['outlook', 'Outlook', '#3a9fe5'], ['yahoo', 'Yahoo', '#9a5bff'], ['icloud', 'iCloud', '#5cb8f5'], ['proton', 'Proton', '#9a7dff'],
];
const WINDOWS = '<svg class="platform-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5.1 10.7 4v7H2zm9.8-1.2L22 2.5V11h-10.2zM2 13h8.7v7L2 18.8zm9.8 0H22v8.5l-10.2-1.4z"/></svg>';
const STEPS = [
  'M5 14 L5 22 Q5 24 7 24 L21 24 Q23 24 23 22 L23 14|M14 3 L14.2 16 M9 11 L14 16 L19 11',
  'M5 5 L12 5 L12 12 L5 12Z M16 5 L23 5 L23 12 L16 12Z M5 16 L12 16 L12 23 L5 23Z|M19.5 16 L19.5 23 M16 19.5 L23 19.5',
  'M5 13 Q5 12 6 12 L22 12 Q23 12 23 13 L23 22 Q23 24 21 24 L7 24 Q5 24 5 22Z|M9 12 L9 9 Q9 4 14 4 Q19 4 19 9 L19 12',
  'M14 4 Q8 5 8 12 L8.2 17 L6 20.5 L22 20.6 L19.8 17 L20 12 Q20 5 14 4Z|M11 23.5 Q14 26.5 17 23.5',
];

function page(lang) {
  const ar = lang === 'ar';
  const t = (en, arabic) => (ar ? arabic : en);
  const up = ar ? '../' : '';
  const out = (href, label, cls = '') => `<a${cls && ` class="${cls}"`} href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const shot = (name, alt, size = [2160, 1350], extra = '') =>
    `<figure class="shot framed${extra}"><img loading="lazy" src="${up}assets/${name}.webp" width="${size[0]}" height="${size[1]}" alt="${alt}"></figure>`;
  const points = (items, cls = '') => `<ul${cls && ` class="${cls}"`}>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
  const copy = (title, text, items) => `<div class="feat-copy"><h3>${title}</h3><p>${text}</p>${items ? points(items) : ''}</div>`;
  const wide = (id, title, text, picture, items) =>
    `<div class="feat-wide" id="${id}">${copy(title, text)}${picture}${points(items, 'feat-cols')}</div>`;
  const row = (id, title, text, items, picture, flip) =>
    `<div class="feat-row${flip ? ' flip' : ''}" id="${id}">${copy(title, text, items)}${picture}</div>`;
  const group = (title, items) =>
    `<div class="fgroup"><h3>${title}</h3><ul>${items.map(([name, text]) => `<li><strong>${name}</strong><span>${text}</span></li>`).join('')}</ul></div>`;
  const title = t('Lamma - All your chats and mail in one window', 'Lamma لمّة - كل محادثاتك وبريدك في نافذة واحدة');
  const about = t(
    'WhatsApp, Messenger, Instagram, Telegram, Discord, Teams, Google Meet, Gmail and Outlook in one Windows app. Free, no account, no server of ours.',
    'واتساب وماسنجر وإنستجرام وتيليجرام وديسكورد وTeams وGoogle Meet وGmail وOutlook في تطبيق واحد لويندوز. مجاني، بلا حساب، وبلا خادم لنا.',
  );
  const here = ar ? `${SITE}ar/` : SITE;

  return `<!doctype html>
<html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${about}">
<link rel="canonical" href="${here}">
<link rel="alternate" hreflang="en" href="${SITE}">
<link rel="alternate" hreflang="ar" href="${SITE}ar/">
<meta name="theme-color" content="#0c0e12">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}assets/icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Lamma">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="${here}">
<meta property="og:image" content="${SITE}assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Figtree:wght@400;500;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap">
<script>if(!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.classList.add("js");setTimeout(function(){if(!window.__m)document.documentElement.classList.remove("js")},3500)}</script>
<link rel="stylesheet" href="${up}vendor/lenis.css">
<link rel="stylesheet" href="${up}style.css">
</head>
<body>
<a class="skip" href="#main">${t('Skip to content', 'انتقل إلى المحتوى')}</a>

<header class="nav">
  <div class="wrap nav-row">
    <a class="brand" href="#top" aria-label="${t('Lamma home', 'بداية الصفحة')}"><img class="logo brand-logo" src="${up}favicon.svg" width="28" height="28" alt=""><span>Lamma</span></a>
    <nav aria-label="${t('Primary', 'الرئيسية')}">
      <a href="#new">${t('What it does', 'ماذا يقدّم')}</a>
      <a href="#showcase">${t('Themes', 'الثيمات')}</a>
      <a href="#remote">${t('Privacy', 'الخصوصية')}</a>
      <a href="#features">${t('Features', 'المزايا')}</a>
      <a href="#download">${t('Download', 'التنزيل')}</a>
      ${out(REPO, 'GitHub')}
    </nav>
    ${ar ? '<a class="lang-switch" lang="en" href="../index.html">English</a>' : '<a class="lang-switch" lang="ar" href="ar/index.html">العربية</a>'}
  </div>
</header>

<main id="main">
  <section class="hero" id="top">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <h1>${t('All your chats and mail, one calm window.', 'كل محادثاتك وبريدك في نافذة واحدة هادئة.')}</h1>
        <p class="lead">${t(
          'Lamma (لمّة, “everyone gathered”) puts WhatsApp, Messenger, Instagram, Telegram, Teams, Gmail and more side by side, and tells you who needs you.',
          'لمّة تجمع واتساب وماسنجر وإنستجرام وتيليجرام وTeams وGmail وغيرها في مكان واحد، وتخبرك من يحتاجك.',
        )}</p>
        <div class="cta">
          <a class="btn primary lg download-action" href="${REPO}/releases/latest" target="_blank" rel="noopener noreferrer" data-dl="setup">${WINDOWS}<span class="download-label"><span class="download-title">${t('Download for Windows', 'تنزيل لويندوز')}</span></span></a>
          <a class="btn secondary lg" href="#new">${t('See what it does', 'شاهد ما يقدّمه')}</a>
        </div>
      </div>
      <figure class="shot framed hero-shot"><img src="${up}assets/${ar ? 'hero-ar' : 'hero'}.webp" width="1680" height="1050" alt="${t('Lamma’s Home, saying 38 unread, mostly in WhatsApp', 'الشاشة الرئيسية في Lamma وتعرض عدد الرسائل غير المقروءة')}"></figure>
    </div>
  </section>

  <section class="works" aria-label="${t('Works with', 'يعمل مع')}">
    <div class="wrap works-row">
      <ul class="badges">${MARKS.map(([id, name, colour]) => `<li><span class="mark brand" style="color:${colour}" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="${logo(id)}"/></svg></span> <bdi>${name}</bdi></li>`).join('')}</ul>
      <p class="muted">${t('The official websites, with your own sign-ins. Signal and Slack open their own Windows apps.', 'المواقع الرسمية نفسها وبحساباتك أنت. ويفتح Signal وSlack تطبيقيهما على ويندوز.')}</p>
    </div>
  </section>

  <section id="new" aria-labelledby="new-h">
    <div class="wrap">
      <h2 id="new-h">${t('Less window hopping', 'تنقّل أقل بين النوافذ')}</h2>
      <p class="section-lead">${t('One dock, one Home, one place for notifications.', 'شريط واحد، وشاشة رئيسية واحدة، ومكان واحد للإشعارات.')}</p>
      ${wide('home', t('Home knows who needs you', 'الرئيسية تعرف من يحتاجك'), t('Unread numbers from every chat app, the busiest first, with mail kept apart so it never drowns your friends.', 'أعداد غير المقروء من كل تطبيقات المحادثة، والأكثر أولًا، والبريد منفصل حتى لا يطغى على أصدقائك.'),
        shot(ar ? 'home-ar' : 'home', t('Home listing WhatsApp, Discord, Teams and Messenger with their unread numbers and the latest arrivals', 'الرئيسية وتعرض التطبيقات وأعداد الرسائل غير المقروءة وآخر ما وصل')),
        [t('Click a row to land in that app.', 'اضغط على أي صف لتنتقل إلى التطبيق.'), t('Ctrl+K jumps anywhere from the keyboard.', 'Ctrl+K ينقلك إلى أي مكان من لوحة المفاتيح.'), t('Mar3y the cat keeps you company, if you like.', 'القط مرعي يؤنسك إن أردت.')])}
      ${row('dock', t('Your apps, your order', 'تطبيقاتك بترتيبك'), t('Drag apps in the dock to where you want them. Everything else follows.', 'اسحب التطبيقات في الشريط إلى المكان الذي تريده، ويتبعها كل شيء آخر.'),
        [t('Up to nine accounts per app, each signed in separately.', 'حتى تسعة حسابات لكل تطبيق، ولكل منها تسجيل دخول مستقل.'), t('Hide the dock with Ctrl+B, or close Lamma to the tray.', 'أخفِ الشريط بـ Ctrl+B أو أغلق Lamma إلى جوار الساعة.')],
        shot('drag', t('Instagram being dragged to a new place in the dock', 'سحب إنستجرام إلى مكان جديد في الشريط'), [1350, 1140]))}
      ${wide('mail', t('Gmail and Outlook in one inbox', 'Gmail وOutlook في صندوق وارد واحد'), t('Keep their websites, or let Lamma show your mail itself through Google’s and Microsoft’s official access.', 'أبقِ موقعيهما، أو دع Lamma تعرض بريدك بنفسها عبر الوصول الرسمي من Google وMicrosoft.'),
        shot('inbox', t('Mail from Gmail and Outlook in one list, with one mail open beside it', 'بريد Gmail وOutlook في قائمة واحدة وبجانبها رسالة مفتوحة')),
        [t('Read, reply, search, archive and delete.', 'اقرأ ورُدّ وابحث وأرشف واحذف.'), t('Pictures in mail stay blocked until you allow them.', 'تبقى الصور في الرسائل محجوبة حتى تسمح بها.'), t('Needs a one-time setup, explained step by step.', 'يحتاج إعدادًا لمرة واحدة مشروحًا خطوة بخطوة.')])}
      ${row('look', t('One look for all of them', 'مظهر واحد للجميع'), t('Lamma’s colours reach into WhatsApp, Messenger, Instagram, Discord, Telegram, Teams and Outlook, not just the frame around them.', 'تصل ألوان Lamma إلى داخل واتساب وماسنجر وإنستجرام وديسكورد وتيليجرام وTeams وOutlook، لا إلى الإطار حولها فقط.'),
        [t('Match them all, give one a theme of its own, or leave it as it is.', 'وحّدها كلها، أو امنح أحدها ثيمًا خاصًا، أو اتركه كما هو.'), t('A shared layout for five chat apps, as far as each site allows.', 'تخطيط مشترك لخمسة تطبيقات محادثة بقدر ما يسمح كل موقع.')],
        shot('apps', t('Settings with a look and a layout for each app, one theme list open', 'الإعدادات وفيها مظهر وتخطيط لكل تطبيق')), true)}
      ${wide('memory', t('Honest about memory', 'صراحة بشأن الذاكرة'), t('Real websites need real memory. These are measured with seven apps open and nobody signed in; your numbers will be higher once your chats load.', 'المواقع الحقيقية تحتاج ذاكرة حقيقية. قيست هذه الأرقام بسبعة تطبيقات مفتوحة دون تسجيل دخول، وستزيد عندما تُحمَّل محادثاتك.'),
        `<table class="gains"><thead><tr><td></td><th scope="col">${t('Memory', 'الذاكرة')}</th></tr></thead><tbody>
          <tr><th scope="row">${t('A browser engine per app', 'محرك متصفح لكل تطبيق')}</th><td>1,195 – 1,348 MB</td></tr>
          <tr><th scope="row">${t('One shared engine (default)', 'محرك واحد مشترك (الافتراضي)')}</th><td>960 MB</td></tr>
          <tr><th scope="row">${t('Shared, four apps asleep', 'مشترك مع أربعة تطبيقات نائمة')}</th><td>617 MB</td></tr></tbody></table>`,
        [t('You choose which apps may sleep and when.', 'أنت تختار أي التطبيقات تنام ومتى.'), t('An app that plays sound, such as a call, stays awake.', 'التطبيق الذي يصدر صوتًا، كالمكالمة، يبقى مستيقظًا.'), t('The installer is about 4.4 MB.', 'حجم المثبّت نحو 4.4 ميجابايت.')])}
    </div>
  </section>

  <section id="showcase" aria-labelledby="showcase-h">
    <div class="wrap">
      <h2 id="showcase-h">${t('Fourteen themes, light and dark', 'أربعة عشر ثيمًا، فاتحة وداكنة')}</h2>
      <p class="section-lead">${t('Real screenshots, with sample data. Ten icon styles and 25 fonts go with them.', 'لقطات حقيقية ببيانات تجريبية، ومعها عشرة أنماط أيقونات و25 خطًا.')}</p>
      <div class="showcase">
        ${[
          ['aurora', 'Aurora', t('Violet and teal light on midnight blue.', 'ضوء بنفسجي وفيروزي على أزرق ليلي.')],
          ['clay', 'Clay', t('Warm sand and terracotta.', 'رمل دافئ وطين محروق.')],
          ['graphite', 'Graphite', t('Pure greys, nothing else.', 'درجات رمادية فقط.')],
          ['glacier', 'Glacier', t('Clear, cold glass.', 'زجاج صافٍ بارد.')],
          ['dusk', 'Dusk', t('The last minutes of a sunset.', 'آخر دقائق الغروب.')],
          ['paper', 'Paper', t('Ruled paper and ink.', 'ورق مسطّر وحبر.')],
        ].map(([id, name, text]) => `<figure class="shot"><img loading="lazy" src="${up}assets/t-${id}.webp" width="1440" height="900" alt="${name}"><figcaption><strong>${name}.</strong> ${text}</figcaption></figure>`).join('\n        ')}
      </div>
    </div>
  </section>

  <section id="remote" aria-labelledby="remote-h">
    <div class="wrap">
      <div class="remote-copy">
        <h2 id="remote-h">${t('Your chats stay yours.', 'محادثاتك تبقى لك.')}</h2>
        <p class="section-lead">${t('Lamma has no server, no account and no tracking. You sign in on the official websites, inside a browser engine on your PC.', 'لا خادم لـ Lamma ولا حساب ولا تتبّع. تسجّل الدخول في المواقع الرسمية داخل محرك متصفح على جهازك.')}</p>
        <ul class="remote-points">
          <li><strong>${t('Never reads your chats', 'لا تقرأ محادثاتك')}</strong><span>${t('It only sees what a browser window shows about a page: its address, its title with the unread number, and whether it plays sound.', 'ترى فقط ما تعرفه نافذة المتصفح عن الصفحة: عنوانها، واسمها بعدد غير المقروء، وهل تصدر صوتًا.')}</span></li>
          <li><strong>${t('Never acts for you', 'لا تتصرف نيابة عنك')}</strong><span>${t('No clicking or typing in a chat site. Lamma only adds a stylesheet for the colours, and you can switch that off.', 'لا نقر ولا كتابة داخل مواقع المحادثة. تضيف Lamma أوراق أنماط للألوان فقط ويمكنك إيقافها.')}</span></li>
          <li><strong>${t('Mail is not saved', 'البريد لا يُحفظ')}</strong><span>${t('Lamma mail is optional. It keeps mail in memory only, and one key on disk, encrypted by Windows.', 'بريد Lamma اختياري. يبقى البريد في الذاكرة فقط، ومفتاح واحد على القرص يشفّره ويندوز.')}</span></li>
          <li><strong>${t('Lock it', 'اقفلها')}</strong><span>${t('With Windows Hello or a PIN, at once or after some time away.', 'بـ Windows Hello أو برقم سري، فورًا أو بعد غيابك.')}</span></li>
          <li><strong>${t('Quiet while you share', 'هادئة أثناء المشاركة')}</strong><span>${t('Notifications pause when Lamma detects an app capturing your screen. It can miss some apps.', 'تتوقف الإشعارات عند رصد تطبيق يلتقط شاشتك، وقد لا يُرصد بعضها.')}</span></li>
          <li><strong>${t('Read the code', 'اقرأ الشيفرة')}</strong><span>${t('All of it is on GitHub under the MIT licence.', 'كلها على GitHub برخصة MIT.')}</span></li>
        </ul>
      </div>
    </div>
  </section>

  <section id="features" aria-labelledby="features-h">
    <div class="wrap">
      <h2 id="features-h">${t('The small things', 'التفاصيل الصغيرة')}</h2>
      <div class="fgroups">
        ${group(t('Notifications', 'الإشعارات'), [
          [t('Per app', 'لكل تطبيق'), t('Windows notifications on or off for each app, with or without the text.', 'إشعارات ويندوز لكل تطبيق على حدة، بالنص أو بدونه.')],
          [t('Quiet hours', 'ساعات هادئة'), t('Silent every night at the times you pick.', 'صمت كل ليلة في الوقت الذي تختاره.')],
          [t('Snooze', 'التأجيل'), t('Mute one app for an hour, four, or until tomorrow.', 'أسكت تطبيقًا لساعة أو أربع أو حتى الغد.')],
        ])}
        ${group(t('Make it yours', 'اجعلها لك'), [
          [t('Icons', 'الأيقونات'), t('Ten styles, from the original logos to Lamma’s own drawings and initials, at the size you like.', 'عشرة أنماط، من الشعارات الأصلية إلى رسوم Lamma والأحرف الأولى، بالحجم الذي يناسبك.')],
          [t('Fonts', 'الخطوط'), t('17 for English and 8 for Arabic, with a live preview, on the websites too.', '17 للإنجليزية و8 للعربية مع معاينة حيّة، وفي المواقع أيضًا.')],
          [t('Mar3y', 'مرعي'), t('A cat you can pet, feed and drag anywhere, or switch off.', 'قط تداعبه وتطعمه وتسحبه إلى أي مكان، أو توقفه.')],
        ])}
        ${group(t('Every day', 'كل يوم'), [
          [t('Starts with Windows', 'تبدأ مع ويندوز'), t('If you want it to.', 'إن أردت ذلك.')],
          [t('Arabic and English', 'العربية والإنجليزية'), t('The whole app, right to left included.', 'التطبيق كله، ومن اليمين إلى اليسار.')],
          [t('Chat only', 'المحادثة فقط'), t('Messenger and Instagram open on messages and leave the feed out.', 'يفتح ماسنجر وإنستجرام على الرسائل دون آخر الأخبار.')],
        ])}
      </div>
    </div>
  </section>

  <section id="how" aria-labelledby="how-h">
    <div class="wrap">
      <h2 id="how-h">${t('How it works', 'كيف تعمل')}</h2>
      <ol class="steps">
        ${[
          [t('Install', 'ثبّت'), t('Run the installer. It needs no administrator rights.', 'شغّل المثبّت، ولا يحتاج صلاحيات المسؤول.')],
          [t('Pick your apps', 'اختر تطبيقاتك'), t('A short welcome asks which ones you use.', 'ترحيب قصير يسألك عن التطبيقات التي تستخدمها.')],
          [t('Sign in', 'سجّل الدخول'), t('Once per app, on its official website.', 'مرة لكل تطبيق في موقعه الرسمي.')],
          [t('Stay in one place', 'ابقَ في مكان واحد'), t('Lamma counts, tells you, and stays quiet when you ask.', 'تعدّ Lamma وتخبرك وتصمت حين تطلب.')],
        ].map(([name, text], i) => {
          const [first, second] = STEPS[i].split('|');
          return `<li><span class="num" aria-hidden="true">${i + 1}</span><svg class="sico" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><path class="dr" pathLength="1" d="${first}"/><path class="dr" pathLength="1" style="--dd:150ms" d="${second}"/></svg><h3>${name}</h3><p>${text}</p></li>`;
        }).join('\n        ')}
      </ol>
    </div>
  </section>

  <section id="download" aria-labelledby="download-h">
    <div class="wrap">
      <h2 id="download-h">${t('Download Lamma', 'تنزيل Lamma')}</h2>
      <p class="section-lead"><span data-version>${t('Latest release', 'أحدث إصدار')}</span>${t(', Windows 10/11 x64. Free under the MIT licence.', '، ويندوز 10/11 x64. مجاني برخصة MIT.')}</p>
      <div class="platform-grid">
        <article class="platform-card">
          <div class="platform-heading">${WINDOWS}<h3>Windows</h3></div>
          <p>${t('Windows 10 or 11 · x64', 'ويندوز 10 أو 11 · x64')}</p>
          <div class="platform-downloads"><a class="platform-download" href="${REPO}/releases/latest" data-dl="setup" target="_blank" rel="noopener noreferrer">${t('Download installer', 'تنزيل المثبّت')} <span>.exe</span></a></div>
        </article>
      </div>
      <p class="note"><strong>SmartScreen.</strong> ${t('The installer is not code signed, so Windows may show “Windows protected your PC”. Choose <strong>More info</strong>, then <strong>Run anyway</strong>.', 'المثبّت غير موقّع رقميًا، فقد يعرض ويندوز رسالة “Windows protected your PC”. اختر <strong>More info</strong> ثم <strong>Run anyway</strong>.')}</p>
      <p class="note"><strong>${t('An early version.', 'إصدار مبكر.')}</strong> ${t('A change on one of the websites can break a colour or a layout. Lamma tells you when a new version is ready and installs it only when you say so.', 'قد يُفسد تغيير في أحد المواقع لونًا أو تخطيطًا. يخبرك Lamma عند توفر إصدار جديد ولا يثبّته إلا بموافقتك.')}</p>
    </div>
  </section>

  <section class="closing" aria-labelledby="closing-h">
    <div class="wrap">
      <img class="closing-mark brand-logo" src="${up}favicon.svg" width="112" height="112" alt="${t('Lamma logo', 'شعار Lamma')}"><h2 id="closing-h">${t('Bring everyone together.', 'اجمع الكل في لمّة.')}</h2>
      <p class="section-lead">${t('One window, and everyone is in it.', 'نافذة واحدة والجميع فيها.')}</p>
      <div class="cta">
        <a class="btn primary lg download-cta" href="#download">${t('Download Lamma', 'تنزيل Lamma')}</a>
        ${out(REPO, t('View on GitHub', 'على GitHub'), 'btn secondary lg download-cta')}
      </div>
    </div>
  </section>
</main>

<footer class="footer">
  <div class="wrap foot-row">
    <div class="brand"><img src="${up}favicon.svg" width="22" height="22" alt=""><span>Lamma</span></div>
    <ul>
      <li>${out(REPO, 'GitHub')}</li>
      <li>${out(`${REPO}/releases`, t('Releases', 'الإصدارات'))}</li>
      <li>${out(`${REPO}/blob/main/LICENSE`, t('MIT licence', 'رخصة MIT'))}</li>
    </ul>
  </div>
  <p class="wrap foot-note">${t('Lamma is an independent project, not made or endorsed by any of the services named here. Their names and logos belong to their owners.', 'Lamma مشروع مستقل لا تصنعه ولا ترعاه أي من الخدمات المذكورة، وأسماؤها وشعاراتها ملك لأصحابها.')}</p>
</footer>

${['release.js', 'vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'vendor/DrawSVGPlugin.min.js', 'vendor/lenis.min.js', 'motion.js'].map((file) => `<script src="${up}${file}" defer></script>`).join('\n')}
</body>
</html>
`;
}

mkdirSync(new URL('ar/', root), { recursive: true });
writeFileSync(new URL('index.html', root), page('en'));
writeFileSync(new URL('ar/index.html', root), page('ar'));
console.log('wrote site/index.html and site/ar/index.html');
