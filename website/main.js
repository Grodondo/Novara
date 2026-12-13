// Novara website: character cards in the sample page, the tour tabs, and download links to the latest release.

const REPO = "Grodondo/Novara";

/* ---------- Motion ---------- */

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const page = document.getElementById("page");
const hero = document.querySelector(".hero");

// The opening: the text and the manuscript settle, then Novara "reads" the page and the names light up one by one.
page.querySelectorAll(".name, .link").forEach((el, i) => el.style.setProperty("--i", i));
requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add("ready")));

// Sections rise into place as they come into view, once.
const revealer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("in");
      revealer.unobserve(entry.target);
    }
  },
  { rootMargin: "0px 0px -12% 0px" },
);
document.querySelectorAll("[data-reveal]").forEach((el) => revealer.observe(el));

// The header gains a background once the page moves under it.
const head = document.querySelector(".site-head");
const tour = document.getElementById("tour");
const onScroll = () => {
  head.classList.toggle("scrolled", scrollY > 8);
  // Over the dark band, the header goes dark with it.
  const band = tour.getBoundingClientRect();
  const mid = head.offsetHeight / 2;
  head.classList.toggle("dark", band.top < mid && band.bottom > mid);
};
addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* ---------- Character details, fanned out around the name (as in the app) ---------- */

let cast = {};
fetch("cast.json")
  .then((r) => (r.ok ? r.json() : {}))
  .then((data) => (cast = data))
  .catch(() => {});

const WHO = { elena: "Elena Marsh", voss: "Isidro Voss", tobin: "Old Tobin", wren: "Wren" };
const AVATAR = '<svg viewBox="0 0 24 24" width="66" height="66" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>';

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

/** Estimated height of a text card, so the fan can be laid out before anything is measured. */
const textHeight = (text, perLine, lines = 4) => 40 + Math.min(lines, Math.ceil(text.length / perLine)) * 19;

/** The cards for one character, most important first: the same set and order as Novara's own. */
function cardsFor(c, narrow) {
  const textW = narrow ? 0 : 232;
  const perLine = narrow ? 22 : 30;
  const list = [
    {
      key: "portrait",
      w: 156,
      h: 176,
      tone: "primary",
      html: '<span class="avatar" style="background:' + esc(c.color) + '">' + AVATAR + '</span><strong class="fan-name">' + esc(c.name) + "</strong>",
    },
  ];
  for (const src of c.gallery.slice(0, 4)) {
    list.push({ key: "image", w: 118, h: 118, tone: "image", html: '<img src="' + esc(src) + '" alt="" />' });
  }
  const facts = [c.role, c.age && "Age " + c.age].filter(Boolean).join(" · ");
  if (facts) list.push({ key: "facts", w: 190, h: 58, html: "<small>Role</small>" + esc(facts) });
  if (c.aliases.length) {
    list.push({
      key: "aliases",
      w: 200,
      h: 56 + Math.ceil(c.aliases.join(", ").length / 26) * 19,
      html: '<small>Also goes by</small><span class="chips">' + c.aliases.map((a) => "<em>" + esc(a) + "</em>").join("") + "</span>",
    });
  }
  const texts = [
    ["Summary", c.summary],
    ["Appearance", c.appearance],
    ["Personality", c.personality],
    ["Backstory", c.backstory],
  ];
  for (const [label, text] of narrow ? texts.slice(0, 1) : texts) {
    if (text && text.trim()) list.push({ key: label, w: textW, h: textHeight(text, perLine), html: "<small>" + label + "</small><p>" + esc(text) + "</p>" });
  }
  if (!narrow) {
    for (const field of c.fields.filter((x) => x.key.trim() && x.value.trim()).slice(0, 3)) {
      list.push({ key: "field", w: 190, h: 58, html: "<small>" + esc(field.key) + "</small>" + esc(field.value) });
    }
  }
  list.push({
    key: "appears",
    w: 190,
    h: 58,
    html: "<small>In the book</small>" + (c.scenes ? plural(c.scenes, "scene", "scenes") + " · " + plural(c.mentions, "mention", "mentions") : "Not mentioned yet"),
  });
  list.push({ key: "open", w: 168, h: 44, tone: "action", html: "See the character cards" });
  return list.slice(0, 13);
}

/**
 * Places cards in a fan around the name, opening toward the middle of the screen so nothing leaves it.
 * The same algorithm as Novara's src/lib/radial.ts.
 */
function layoutRadial(center, sizes, viewport, radius = 175) {
  const MARGIN = 14;
  const GAP = 10;
  const CLEARANCE = 54;
  const overlaps = (p, q) => p.x < q.x + q.w + GAP && p.x + p.w + GAP > q.x && p.y < q.y + q.h + GAP && p.y + p.h + GAP > q.y;
  const inside = (r) => r.x >= MARGIN && r.y >= MARGIN && r.x + r.w <= viewport.w - MARGIN && r.y + r.h <= viewport.h - MARGIN;
  const touchesCenter = (r) => {
    const nx = Math.max(r.x, Math.min(center.x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(center.y, r.y + r.h));
    return Math.hypot(nx - center.x, ny - center.y) < CLEARANCE;
  };
  const toward = Math.atan2(viewport.h / 2 - center.y, viewport.w / 2 - center.x);
  const slots = [];
  [1, 1.3, 1.6, 1.9, 2.25, 2.65].forEach((k, ring) => {
    for (let i = 0; i < 48; i++) {
      const angle = (i * Math.PI) / 24;
      let diff = Math.abs(angle - toward) % (2 * Math.PI);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      slots.push({ x: center.x + radius * k * Math.cos(angle), y: center.y + radius * k * Math.sin(angle), rank: ring * 10 + diff });
    }
  });
  slots.sort((p, q) => p.rank - q.rank);
  const placed = [];
  return sizes.map((size) => {
    const rectAt = (p) => ({ x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h });
    const fit = slots.find((slot) => {
      const r = rectAt(slot);
      return inside(r) && !touchesCenter(r) && !placed.some((p) => overlaps(r, p));
    });
    const point = fit || {
      x: Math.min(viewport.w - MARGIN - size.w / 2, Math.max(MARGIN + size.w / 2, center.x + radius * Math.cos(toward))),
      y: Math.min(viewport.h - MARGIN - size.h / 2, Math.max(MARGIN + size.h / 2, center.y + radius * Math.sin(toward))),
    };
    placed.push(rectAt(point));
    return point;
  });
}

/** Phones: two columns of cards on the side of the name with more room, as many as fit. */
function layoutColumns(center, cards, viewport) {
  const M = 14;
  const GAP = 10;
  const colW = (viewport.w - M * 2 - GAP) / 2;
  const below = center.y < viewport.h / 2;
  const top = below ? center.y + 34 : M;
  const bottom = below ? viewport.h - M : center.y - 34;
  const cols = [top, top];
  const out = [];
  for (const card of cards) {
    const wide = card.w === 0;
    const h = wide ? textHeight(card.html.replace(/<[^>]+>/g, ""), 40) : card.h;
    const col = wide ? (cols[0] > cols[1] ? 0 : 1) : cols[0] <= cols[1] ? 0 : 1;
    const y = wide ? Math.max(cols[0], cols[1]) : cols[col];
    if (y + h > bottom) continue;
    const w = wide ? colW * 2 + GAP : colW;
    const x = wide ? M : M + col * (colW + GAP);
    if (wide) cols[0] = cols[1] = y + h + GAP;
    else cols[col] = y + h + GAP;
    out.push({ card: { ...card, w, h }, x: x + w / 2, y: y + h / 2 });
  }
  // Fill from the name outward when the cards go above it.
  if (!below) {
    const used = Math.max(cols[0], cols[1]) - GAP;
    const shift = bottom - used;
    for (const p of out) p.y += shift;
  }
  return out;
}

let fan = null;
let fanFor = null;
let fanScroll = 0;

function closeFan(returnFocus) {
  if (!fan) return;
  const old = fan;
  const button = fanFor;
  fan = null;
  fanFor = null;
  button?.setAttribute("aria-expanded", "false");
  old.classList.add("closing");
  setTimeout(() => old.remove(), reduceMotion.matches ? 0 : 180);
  if (returnFocus) button?.focus();
}

function openFan(button) {
  const c = cast[WHO[button.dataset.who]];
  if (!c) return;
  closeFan(false);
  const rect = button.getClientRects()[0] || button.getBoundingClientRect();
  const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  const viewport = { w: innerWidth, h: innerHeight };
  const narrow = viewport.w < 640;
  const cards = cardsFor(c, narrow);
  const placed = narrow
    ? layoutColumns(center, cards, viewport)
    : layoutRadial(center, cards, viewport).map((p, i) => ({ card: cards[i], x: p.x, y: p.y }));

  const el = document.createElement("div");
  el.className = "fan";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", c.name + ", details");
  el.tabIndex = -1;
  el.style.setProperty("--fan", c.color);
  el.style.setProperty("--cx", center.x + "px");
  el.style.setProperty("--cy", center.y + "px");

  const lines = placed
    .map((p, i) => {
      const len = Math.hypot(p.x - center.x, p.y - center.y);
      return '<line x1="' + center.x + '" y1="' + center.y + '" x2="' + p.x + '" y2="' + p.y + '" style="--len:' + len + ";animation-delay:" + i * 45 + 'ms" />';
    })
    .join("");
  el.innerHTML =
    '<svg class="fan-lines" width="100%" height="100%">' + lines + "</svg>" +
    '<div class="fan-center" style="left:' + center.x + "px;top:" + center.y + 'px">' + esc(c.name) + "</div>" +
    placed
      .map((p, i) => {
        const { card } = p;
        const tag = card.tone === "action" ? "button" : "div";
        const style = "left:" + p.x + "px;top:" + p.y + "px;width:" + card.w + "px;min-height:" + card.h + "px;--dx:" + (center.x - p.x) + "px;--dy:" + (center.y - p.y) + "px;animation-delay:" + i * 45 + "ms";
        return "<" + tag + ' class="fan-card' + (card.tone ? " tone-" + card.tone : "") + '" style="' + style + '">' + card.html + "</" + tag + ">";
      })
      .join("") +
    '<button class="fan-close" aria-label="Close">×</button>';

  el.addEventListener("click", (e) => {
    if (e.target === el || e.target.closest(".fan-lines") || e.target.closest(".fan-close")) closeFan(true);
    else if (e.target.closest(".tone-action")) {
      closeFan(false);
      choose(document.getElementById("f-characters"), false);
      showcase.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "center" });
    }
  });
  document.body.append(el);
  fan = el;
  fanFor = button;
  fanScroll = scrollY;
  button.setAttribute("aria-expanded", "true");
  el.focus({ preventScroll: true });
}

for (const button of page.querySelectorAll(".name")) {
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => (fanFor === button ? closeFan(true) : openFan(button)));
}
addEventListener("keydown", (e) => e.key === "Escape" && closeFan(true));
addEventListener("resize", () => closeFan(false));
// The cards are pinned to where the name was, so they go once the page has really moved.
addEventListener("scroll", () => fan && Math.abs(scrollY - fanScroll) > 40 && closeFan(false), { passive: true });

// Hovering the place link previews it, as in the app.
const link = document.getElementById("saltmere");
const preview = document.getElementById("preview");
const showPreview = () => {
  const pageBox = page.getBoundingClientRect();
  const box = link.getBoundingClientRect();
  const left = Math.max(12, Math.min(box.left - pageBox.left, pageBox.width - preview.offsetWidth - 12));
  preview.style.left = left + "px";
  preview.style.top = box.bottom - pageBox.top + 6 + "px";
  preview.classList.add("on");
};
const hidePreview = () => preview.classList.remove("on");
link.addEventListener("mouseenter", showPreview);
link.addEventListener("focus", showPreview);
link.addEventListener("click", () => (preview.classList.contains("on") ? hidePreview() : showPreview()));
link.addEventListener("mouseleave", hidePreview);
link.addEventListener("blur", hidePreview);

/* ---------- The tour: one window, a few features, gently cycling until someone picks one ---------- */

const showcase = document.querySelector(".showcase");
const features = [...showcase.querySelectorAll('[role="tab"]')];
const screen = document.getElementById("screen");
const screenImages = [...screen.querySelectorAll("img")];
const pauses = new Set();

function selectFeature(tab, focus) {
  for (const t of features) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  }
  for (const img of screenImages) {
    const on = img.dataset.shot === tab.dataset.shot;
    img.classList.toggle("on", on);
    img.toggleAttribute("aria-hidden", !on);
  }
  screen.setAttribute("aria-labelledby", tab.id);
  if (focus) tab.focus();
}

/** Choosing a feature yourself stops the cycling for good. */
function choose(tab, focus) {
  showcase.classList.remove("auto");
  selectFeature(tab, focus);
}

const pause = (why, on) => {
  if (on) pauses.add(why);
  else pauses.delete(why);
  showcase.classList.toggle("paused", pauses.size > 0);
};

if (!reduceMotion.matches) showcase.classList.add("auto");
// The active feature's bar fills up; when it is full, the next feature takes over.
showcase.addEventListener("animationend", (e) => {
  if (!e.target.classList.contains("bar") || !showcase.classList.contains("auto")) return;
  const i = features.indexOf(e.target.parentElement);
  selectFeature(features[(i + 1) % features.length], false);
});
showcase.addEventListener("mouseenter", () => pause("hover", true));
showcase.addEventListener("mouseleave", () => pause("hover", false));
showcase.addEventListener("focusin", () => pause("focus", true));
showcase.addEventListener("focusout", () => pause("focus", false));
document.addEventListener("visibilitychange", () => pause("hidden", document.hidden));
new IntersectionObserver(([entry]) => pause("away", !entry.isIntersecting), { threshold: 0.4 }).observe(showcase);

features.forEach((tab, i) => {
  tab.addEventListener("click", () => choose(tab, false));
  tab.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) choose(features[(i + step + features.length) % features.length], true);
    else if (e.key === "Home") choose(features[0], true);
    else if (e.key === "End") choose(features[features.length - 1], true);
    else return;
    e.preventDefault();
  });
});
// The other screenshots are lazy; fetch them once the page has settled so each change is instant.
addEventListener("load", () => screenImages.forEach((img) => (img.loading = "eager")));

/* ---------- Downloads ---------- */

/** Which file each download link should point to, by its name in the release. */
const ASSETS = {
  "windows-setup": (n) => /_x64-setup\.exe$/i.test(n),
  "windows-portable": (n) => /windows.*\.exe$/i.test(n),
  "mac-arm": (n) => /aarch64\.dmg$/i.test(n),
  "mac-intel": (n) => /x64\.dmg$/i.test(n),
  "linux-appimage": (n) => /\.AppImage$/i.test(n),
  "linux-deb": (n) => /\.deb$/i.test(n),
  "linux-rpm": (n) => /\.rpm$/i.test(n),
};

function detectSystem() {
  const platform = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent).toLowerCase();
  if (platform.includes("win")) return "windows";
  if (platform.includes("mac")) return "mac";
  if (platform.includes("linux") && !/android/i.test(navigator.userAgent)) return "linux";
  return null;
}

const HERO_ASSET = { windows: "windows-setup", mac: "mac-arm", linux: "linux-appimage" };
const SYSTEM_NAME = { windows: "Windows", mac: "macOS", linux: "Linux" };

async function linkDownloads() {
  const system = detectSystem();
  const hero = document.getElementById("hero-download");
  if (system) {
    document.getElementById(`p-${system}`)?.classList.add("mine");
    hero.textContent = `Download for ${SYSTEM_NAME[system]}`;
    // Until the release is known, the button scrolls to the download choices.
    hero.href = "#download";
  }

  let release;
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) return;
    release = await response.json();
  } catch {
    return; // offline or rate-limited: the links keep pointing at the releases page
  }

  const version = String(release.tag_name || "").replace(/^v/, "");
  const urls = {};
  for (const [key, matches] of Object.entries(ASSETS)) {
    const asset = release.assets?.find((a) => matches(a.name));
    if (asset) urls[key] = asset.browser_download_url;
  }
  for (const link of document.querySelectorAll("[data-asset]")) {
    if (urls[link.dataset.asset]) link.href = urls[link.dataset.asset];
  }
  if (version) {
    document.getElementById("download-lede").textContent = `Version ${version}, free, for Windows, macOS and Linux. Once installed, Novara tells you when a new version is ready.`;
    document.getElementById("hero-note").textContent = system
      ? `Version ${version}. Also for ${Object.entries(SYSTEM_NAME).filter(([k]) => k !== system).map(([, v]) => v).join(" and ")}.`
      : `Version ${version}, for Windows, macOS and Linux.`;
  }
  // Apple Silicon and Intel Macs can't be told apart reliably from a browser, so macOS visitors choose below.
  if (system && system !== "mac" && urls[HERO_ASSET[system]]) hero.href = urls[HERO_ASSET[system]];
}

linkDownloads();
