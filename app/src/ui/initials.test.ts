import { expect, it } from "vitest";
import { initialsFor } from "./initials";

it.each([
  ["gmail", "", "Gm"], ["gmail_2", "", "G2"], ["gmail_2", " work ", "GW"], ["outlook_2", "Work", "OW"],
  ["gmail", "العمل", "Gع"], ["gmail", "الشخصي", "Gش"], ["gmail", "👩‍💻 dev", "G👩‍💻"], ["slack", "", "Sl"],
] as const)("%s called %j", (id, name, expected) => expect(initialsFor(id, name)).toBe(expected));
