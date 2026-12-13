// Novara website: character cards in the sample page, the tour tabs, and download links to the latest release.

const REPO = "Grodondo/Novara";

/* ---------- Character cards ---------- */

const CAST = {
  elena: { name: "Elena Marsh", role: "Protagonist, 29", summary: "A salt-pan inspector who finds a ledger that was never meant to be read.", aliases: "Ellie, the Marsh girl" },
  voss: { name: "Isidro Voss", role: "Antagonist, 54", summary: "Harbour captain and quiet owner of half the coast. Believes order is the only kindness.", aliases: "Captain Voss, the Captain" },
  tobin: { name: "Old Tobin", role: "Mentor, 71", summary: "Retired harbourmaster who keeps the tide tables in his head and the town’s secrets in a biscuit tin.", aliases: "Tobin, the harbourmaster" },
  wren: { name: "Wren", role: "Ally, 12", summary: "A stowaway child who knows every hiding place on the docks and has never once been caught.", aliases: "the stowaway" },
};

const page = document.getElementById("page");
const card = document.getElementById("card");
let openFor = null;
let hideTimer = 0;

function showCard(button) {
  clearTimeout(hideTimer);
  if (openFor === button) return;
  const who = CAST[button.dataset.who];
  if (!who) return;
  openFor?.setAttribute("aria-expanded", "false");
  openFor = button;
  button.setAttribute("aria-expanded", "true");
  card.style.setProperty("--c", getComputedStyle(button).getPropertyValue("--c"));
  card.querySelector("#card-name").textContent = who.name;
  card.querySelector("#card-role").textContent = who.role;
  card.querySelector("#card-summary").textContent = who.summary;
  card.querySelector("#card-aliases").textContent = `Also goes by ${who.aliases}`;
  card.hidden = false;
  placeCard(button);
}

/** Puts the card under the name, or above it when there is no room below, kept inside the page. */
function placeCard(button) {
  const pageBox = page.getBoundingClientRect();
  const nameBox = button.getClientRects()[0] ?? button.getBoundingClientRect();
  const width = card.offsetWidth;
  const left = Math.max(12, Math.min(nameBox.left - pageBox.left - 18, pageBox.width - width - 12));
  let top = nameBox.bottom - pageBox.top + 8;
  if (top + card.offsetHeight > pageBox.height + 40) top = nameBox.top - pageBox.top - card.offsetHeight - 8;
  card.style.left = `${left}px`;
  card.style.top = `${Math.max(8, top)}px`;
}

function hideCard() {
  openFor?.setAttribute("aria-expanded", "false");
  openFor = null;
  card.hidden = true;
}

const hideSoon = () => {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hideCard, 180);
};

for (const button of page.querySelectorAll(".name")) {
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "card");
  button.addEventListener("mouseenter", () => showCard(button));
  button.addEventListener("mouseleave", hideSoon);
  button.addEventListener("focus", () => showCard(button));
  button.addEventListener("blur", hideSoon);
  // Touch screens have no hover: a tap opens the card, a second tap closes it.
  button.addEventListener("click", (e) => {
    e.preventDefault();
    if (openFor === button && e.pointerType === "touch") hideCard();
    else showCard(button);
  });
}
card.addEventListener("mouseenter", () => clearTimeout(hideTimer));
card.addEventListener("mouseleave", hideSoon);
document.addEventListener("keydown", (e) => e.key === "Escape" && hideCard());
document.addEventListener("pointerdown", (e) => {
  if (openFor && !card.contains(e.target) && !e.target.closest?.(".name")) hideCard();
});
window.addEventListener("resize", () => openFor && placeCard(openFor));

/* ---------- Tour tabs ---------- */

const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
const panel = document.getElementById("panel");
const shot = document.getElementById("panel-shot");
const panelText = document.getElementById("panel-text");
const texts = Object.fromEntries([...document.getElementById("tour-texts").content.querySelectorAll("p")].map((p) => [p.dataset.for, p.textContent]));

function selectTab(tab, focus) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  }
  panel.setAttribute("aria-labelledby", tab.id);
  shot.src = `images/${tab.dataset.shot}.png`;
  shot.alt = tab.dataset.alt;
  panelText.textContent = texts[tab.id];
  if (focus) tab.focus();
}

tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab, false));
  tab.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) selectTab(tabs[(i + step + tabs.length) % tabs.length], true);
    else if (e.key === "Home") selectTab(tabs[0], true);
    else if (e.key === "End") selectTab(tabs[tabs.length - 1], true);
    else return;
    e.preventDefault();
  });
});
// Fetch the other screenshots once the page has settled, so switching tabs is instant.
window.addEventListener("load", () => tabs.forEach((t) => (new Image().src = `images/${t.dataset.shot}.png`)));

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
