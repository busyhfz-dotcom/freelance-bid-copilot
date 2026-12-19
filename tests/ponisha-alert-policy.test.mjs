import test from "node:test";
import assert from "node:assert/strict";
import { eligiblePonishaAlert, isFreshPonishaAlert } from "../worker/src/ponisha-alert-policy.mjs";

const snapshot = { title: "بازطراحی صفحهٔ اصلی", description: "فروشگاه وردپرسی با قالب آماده", count: 4, open: true };
test("alerts only for open WordPress redesign with a verified integer count from 0 to 4", () => {
  for (const count of [0, 1, 2, 3, 4]) assert.equal(eligiblePonishaAlert({ ...snapshot, count }), true);
  for (const count of [null, undefined, "۴", 3.5, 5, 43, -1]) assert.equal(eligiblePonishaAlert({ ...snapshot, count }), false);
  assert.equal(eligiblePonishaAlert({ ...snapshot, open: false }), false);
  assert.equal(eligiblePonishaAlert({ ...snapshot, title: "افزایش سرعت" }), false);
  assert.equal(eligiblePonishaAlert({ ...snapshot, description: "فروشگاه شاپیفای" }), false);
});

test("queued alerts without a current check expire instead of sending", () => {
  const now = Date.parse("2026-12-19T17:00:00Z");
  const checkAt = (age) => ({ ponishaAlert: { ...snapshot, checkedAt: new Date(now - age).toISOString() } });
  assert.equal(isFreshPonishaAlert({}, now), false);
  assert.equal(isFreshPonishaAlert(checkAt(30_000), now), true);
  assert.equal(isFreshPonishaAlert(checkAt(301_000), now), false);
});

test("uses an explicitly scoped total for this project, not pagination or another listing", async () => {
  const { readPonishaAlertSnapshot } = await import("../worker/src/ponisha-alert-policy.mjs");
  const heading = { innerText: "بازطراحی سایت", children: [], getAttribute: () => null, closest: () => null };
  const makeNode = (children, innerText = "", attrs = {}) => {
    const node = {
      children, innerText, closest: () => null, getAttribute: (key) => attrs[key] || null,
      contains(target) { return this === target || children.some((child) => child === target || child.contains?.(target)); },
      querySelectorAll() { return children; }
    };
    for (const child of children) child.parentElement = node;
    return node;
  };
  const desc = makeNode([], "فروشگاه وردپرسی");
  const badge = makeNode([], "باز");
  const header = makeNode([heading, desc, badge], "باز زمان باقی‌مانده برای ارسال پیشنهاد");
  const a = { href: "https://ponisha.ir/project/1234/existing-shop" };
  const wrong = { href: "https://ponisha.ir/project/2012/other-project" };
  const ownCard = makeNode([a], "فرصت انتخاب ۱۴ روز پیشنهادها ۴");
  const anotherCard = makeNode([wrong], "فرصت انتخاب ۱۴ روز پیشنهادها ۰");
  makeNode([header, ownCard, anotherCard]);
  globalThis.location = { href: a.href, hostname: "ponisha.ir", pathname: "/project/1234/existing-shop" };
  globalThis.document = {
    getElementById: (id) => id === "project-desc-1234" ? desc : null,
    querySelector: () => heading,
    querySelectorAll: () => [a, wrong]
  };
  try {
    assert.equal(readPonishaAlertSnapshot()?.count, 4);
    assert.equal(eligiblePonishaAlert(readPonishaAlertSnapshot()), true);
    ownCard.innerText = "فرصت انتخاب ۱۴ روز پیشنهادها ۴۳";
    assert.equal(eligiblePonishaAlert(readPonishaAlertSnapshot()), false);
    ownCard.innerText = "چهار پیشنهادِ نمایش‌داده شده";
    assert.equal(readPonishaAlertSnapshot()?.count, null);
  } finally {
    delete globalThis.location;
    delete globalThis.document;
  }
});
