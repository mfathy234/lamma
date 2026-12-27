/**
 * One layout for the websites, as far as they allow it: the same list width, header height and
 * message shape. Only sites that offer these as named settings are here; everything else about
 * where things sit is up to the site.
 */
import type { WebTab } from "../services";

const LIST = "300px";
const HEADER = "56px";
const ROUND = "14px";

const SITES: Partial<Readonly<Record<WebTab, readonly [selector: string, values: Readonly<Record<string, string>>]>>> = {
  discord: [
    ":root, body, #app-mount, .visual-refresh",
    {
      "custom-guild-list-width": "64px",
      // This one includes the server rail.
      "custom-guild-sidebar-width": `calc(${LIST} + 64px)`,
      "custom-channel-header-height": HEADER,
      "custom-member-list-width": "220px",
    },
  ],
  messenger: [
    ":root, .__fb-dark-mode, .__fb-light-mode",
    { "messenger-sidebar-expanded-width": LIST, "messenger-card-corner-radius": ROUND, "chat-bubble-border-radius": ROUND },
  ],
  instagram: [
    ":root, .__ig-dark-mode, .__ig-light-mode",
    { "messenger-card-corner-radius": ROUND, "chat-bubble-border-radius": ROUND },
  ],
  whatsapp: [":root, body, #app", { "navbar-width": "64px" }],
  telegram: [
    ":root, html, body",
    { "border-radius-messages": ROUND, "border-radius-messages-small": "6px", "border-radius-default": ROUND },
  ],
};

/** WhatsApp has no setting for these, but its two halves carry fixed names. The list is only ever
 * the part without the conversation, so a change on their side cannot squeeze the whole page.
 * New chat, settings and the like slide in on a layer above it, whose edge shows as a line across
 * the conversation unless it is as wide as the list. */
const RULES: Partial<Readonly<Record<WebTab, string>>> = {
  whatsapp: `div:has(> #side):not(:has(#main)) { flex: 0 0 340px !important; width: 340px !important; min-width: 0 !important; max-width: 340px !important; }
[data-testid="drawer-left"], .xevlxbw.xxljpkc { flex: 0 0 340px !important; width: 340px !important; min-width: 0 !important; max-width: 340px !important; }
#main > header { height: ${HEADER} !important; min-height: 0 !important; }`,
};

export const canArrange = (id: WebTab): boolean => id in SITES;

export function layoutCss(id: WebTab): string {
  const site = SITES[id];
  if (!site) return "";
  const [selector, values] = site;
  return `${selector} {\n${Object.entries(values).map(([name, value]) => `  --${name}: ${value} !important;`).join("\n")}\n}\n${RULES[id] ?? ""}`.trim();
}
