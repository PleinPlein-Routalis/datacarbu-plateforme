import { test } from "node:test";
import assert from "node:assert/strict";
import { liensNavigation } from "../frontend/src/lib/nav-apps";

const vers = { lat: 45.75, lng: 4.83 }, de = { lat: 48.85, lng: 2.35 };

test("la destination est transmise aux trois apps, avec ou sans départ", () => {
  for (const depart of [de, null]) for (const mobile of [true, false])
    for (const url of Object.values(liensNavigation(vers, depart, mobile))) assert.ok(url.includes("45.75,4.83"), url);
});
test("le départ GPS est transmis quand il est connu, et absent sinon", () => {
  const l = liensNavigation(vers, de, false);
  assert.ok(l.apple.includes("saddr=48.85,2.35"));
  assert.ok(l.google.includes("origin=48.85,2.35"));
  assert.ok(l.waze.includes("from=ll.48.85,2.35"));
  for (const url of Object.values(liensNavigation(vers, null, false))) assert.ok(!/saddr|origin|from=/.test(url), url);
});
test("Waze : lien d'app sur mobile, site sur ordinateur", () => {
  assert.match(liensNavigation(vers, de, true).waze, /^https:\/\/waze\.com\/ul\?/);
  assert.match(liensNavigation(vers, de, false).waze, /^https:\/\/www\.waze\.com\/live-map\//);
});
