function normalize(value = "") {
  return String(value).normalize("NFKC")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\u200c\u200e\u200f]/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک")
    .replace(/\s+/g, " ").trim();
}

export function eligiblePonishaAlert(snapshot) {
  if (!snapshot?.open || !Number.isInteger(snapshot.count) || snapshot.count < 0 || snapshot.count >= 5) return false;
  const text = normalize([snapshot.title, snapshot.description, ...snapshot.skills || []].filter(Boolean).join(" "));
  const wordpress = /ورد\s*پرس|المنتور|\bwordpress\b|\belementor\b/i.test(text);
  const redesign = /باز\s*طراحی|طراحی\s*مجدد|\bredesign\b|(?:اصلاح|بهبود|تغییر|بازسازی)\s+(?:ظاهر|رابط\s*کاربری|چیدمان|صفحه\s*اصلی|صفحه\s*ی\s*اصلی)/i.test(text);
  return wordpress && redesign;
}

export function isFreshPonishaAlert(project, now = Date.now()) {
  const checkedAt = Date.parse(project?.ponishaAlert?.checkedAt ?? "");
  return Number.isFinite(checkedAt) && checkedAt <= now && now - checkedAt <= 5 * 60_000
    && eligiblePonishaAlert(project.ponishaAlert);
}

// Runs in the page: never take a count from competitor cards or another project.
export function readPonishaAlertSnapshot() {
  const projectId = location.pathname.match(/^\/project\/(\d+)(?:\/|$)/)?.[1];
  if (!projectId) return null;
  const desc = document.getElementById(`project-desc-${projectId}`);
  const heading = document.querySelector("h1");
  if (!desc || !heading) return null;
  const simple = (value) => String(value || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u200c\u200e\u200f]/g, " ").replace(/\s+/g, " ").trim();
  const idOf = (anchor) => {
    try {
      const url = new URL(anchor.href, location.href);
      return url.hostname === location.hostname ? url.pathname.match(/^\/project\/(\d+)(?:\/|$)/)?.[1] : null;
    } catch { return null; }
  };
  const projectLinks = [...document.querySelectorAll('a[href*="/project/"]')];
  let header = desc.parentElement;
  for (let depth = 0; header && depth < 6 && !header.contains(heading); depth++) header = header.parentElement;
  const ownHeader = header?.contains(heading) && !projectLinks.some((a) => header.contains(a) && idOf(a) && idOf(a) !== projectId);
  if (!ownHeader) return null;

  const statusText = simple(header.innerText);
  const explicitOpen = [header, ...header.querySelectorAll("[aria-label],[title]")].some((el) =>
    /پروژه فعال است و در حال دریافت پیشنهادات/.test(simple(el.getAttribute("aria-label") || el.getAttribute("title"))));
  const openBadge = [...header.querySelectorAll("span,small,p,div")].some((el) =>
    !desc.contains(el) && simple(el.innerText) === "باز");
  const open = explicitOpen || (openBadge && /زمان باقی\s*مانده برای ارسال پیشنهاد/.test(statusText));

  const counts = new Set();
  const countFrom = (value) => {
    const matches = [...simple(value).matchAll(/(?:تعداد پیشنهاد(?:ها|ات)?(?:ی ثبت\s*شده)?|پیشنهاد\s*ها)\s*[:：]?\s*(\d{1,6})(?![\d.,٬])/g)];
    for (const match of matches) counts.add(Number(match[1]));
  };
  // Only header controls outside the user-authored brief can carry an authoritative count.
  for (const node of header.querySelectorAll("span,small,p,[aria-label],[title]")) {
    if (desc.contains(node) || node.closest("#project-bids") || node.children.length > 1) continue;
    const value = simple(node.getAttribute("aria-label") || node.getAttribute("title") || node.innerText);
    if (/^(?:تعداد پیشنهاد(?:ها|ات)?(?:ی ثبت\s*شده)?|پیشنهاد\s*ها)\s*[:：]?\s*\d{1,6}$/.test(value)) countFrom(value);
  }
  for (const anchor of projectLinks.filter((a) => idOf(a) === projectId && !header.contains(a))) {
    for (let card = anchor.parentElement, depth = 0; card && depth < 6; card = card.parentElement, depth++) {
      if (card.contains(heading) || projectLinks.some((a) => card.contains(a) && idOf(a) && idOf(a) !== projectId)) break;
      const cardText = simple(card.innerText);
      const count = cardText.match(/فرصت انتخاب.{0,150}?پیشنهاد\s*ها\s*[:：]?\s*(\d{1,6})(?![\d.,٬])/);
      if (count) { counts.add(Number(count[1])); break; }
    }
  }
  return {
    open,
    count: counts.size === 1 ? [...counts][0] : null,
    checkedAt: new Date().toISOString(),
    title: simple(heading.innerText),
    description: simple(desc.innerText)
  };
}
