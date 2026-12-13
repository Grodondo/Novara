/** A made-up book used to try the app out: characters, scenes, linked notes, a pinned map and a canvas. */

export const SAMPLE_TITLE = "The Salt Road";
/** Folder name of the sample book (a book is a plain folder ending in .book). */
export const SAMPLE_FOLDER = `${SAMPLE_TITLE} (sample).book`;
/** The default sections, so empty ones exist on disk too. */
export const SAMPLE_ROOT_FOLDERS = ["Manuscript", "Characters", "Places", "Notes", "Research"];
/** Fixed date for the copy kept in the repository, so regenerating it only changes what the content changes. */
export const SAMPLE_DATE = new Date("2026-12-09T12:00:00Z");

export interface SampleFile {
  path: string;
  text: string;
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** A [[link]] as the editor stores it. */
const L = (target: string, label = target) => `<span class="wikilink" data-wikilink="${target}">${label}</span>`;
const p = (...parts: string[]) => `<p>${parts.join("")}</p>`;
const html = (...blocks: string[]) => blocks.join("\n");

// ---------------------------------------------------------------- pictures

/** A pen-and-ink style sketch of a costume, for the "other images" of a character card. */
function outfit(color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" width="400" height="520">
  <rect width="400" height="520" fill="#f4ecd8"/>
  <g fill="none" stroke="#2b2620" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="200" cy="80" r="40" fill="#e8c4a0"/>
    <path d="M150 130l-40 40 20 150h40l10 160h40l10-160h40l20-150-40-40-50 20z" fill="${color}"/>
    <path d="M150 130c20 30 80 30 100 0M180 320h40M150 170l-30 120M250 170l30 120"/>
  </g>
  <text x="200" y="500" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="20" fill="#5b5447">Travelling coat, front</text>
</svg>`;
}

const SALT_COAST = "Salt Coast.svg";

/** An illustrated parchment map with a coastline, mountains, forest, a river and a road. */
function coastMap(): string {
  const trees = Array.from({ length: 46 }, (_, i) => {
    const x = 760 + ((i * 53) % 280) + (i % 3) * 9;
    const y = 520 + ((i * 37) % 210) + (i % 5) * 5;
    return `<g transform="translate(${x} ${y})"><path d="M0 0l7-18 7 18z" fill="#5d7a45" stroke="#3c5230" stroke-width="1"/></g>`;
  }).join("");
  const peaks = Array.from({ length: 16 }, (_, i) => {
    const x = 860 + (i % 8) * 46 + (i >= 8 ? 20 : 0);
    const y = 250 + Math.floor(i / 8) * 40 + (i % 3) * 8;
    return `<path d="M${x} ${y}l22-46 22 46z" fill="#c9b794" stroke="#6b5a3d" stroke-width="1.5"/><path d="M${x + 22} ${y - 46}l10 22-12 6z" fill="#fff8e6" opacity=".8"/>`;
  }).join("");
  const label = (x: number, y: number, text: string, size = 22) =>
    `<text x="${x}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="${size}" fill="#3a2d1f" stroke="#e8d5a8" stroke-width="3" paint-order="stroke">${text}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000">
  <defs>
    <radialGradient id="sea" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#bcd7d3"/><stop offset="1" stop-color="#8fb7b6"/></radialGradient>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .35  0 0 0 0 .2  0 0 0 .12 0"/></filter>
  </defs>
  <rect width="1600" height="1000" fill="url(#sea)"/>
  <g stroke="#7fa8a8" stroke-width="1.5" fill="none" opacity=".6">
    ${Array.from({ length: 14 }, (_, i) => `<path d="M${60 + i * 110} ${90 + (i % 4) * 230}q18-10 36 0t36 0"/>`).join("")}
  </g>
  <path d="M300 700C250 560 320 430 450 380 520 300 640 250 760 270 860 150 1040 120 1160 190 1290 200 1400 300 1380 430 1470 520 1450 700 1330 780 1200 880 1000 860 900 800 780 880 600 900 480 840 380 810 330 770 300 700z" fill="#7f6a45" opacity=".35" transform="translate(10 12)"/>
  <path d="M300 700C250 560 320 430 450 380 520 300 640 250 760 270 860 150 1040 120 1160 190 1290 200 1400 300 1380 430 1470 520 1450 700 1330 780 1200 880 1000 860 900 800 780 880 600 900 480 840 380 810 330 770 300 700z" fill="#e8d5a8" stroke="#6b5a3d" stroke-width="3"/>
  <path d="M1180 900c40-30 110-20 120 20s-60 70-110 50-30-50-10-70z" fill="#e8d5a8" stroke="#6b5a3d" stroke-width="2.5"/>
  <path d="M160 300c30-40 90-30 100 10s-40 70-85 55-35-45-15-65z" fill="#e8d5a8" stroke="#6b5a3d" stroke-width="2.5"/>
  <rect width="1600" height="1000" filter="url(#paper)" opacity=".5"/>
  ${peaks}
  ${trees}
  <path d="M900 330C880 420 800 470 760 520S700 600 620 640 470 700 420 690" fill="none" stroke="#5f93a8" stroke-width="5" stroke-linecap="round"/>
  <path d="M420 690C470 640 560 600 680 520s260-180 400-210 220 40 270 240" fill="none" stroke="#6b4a2a" stroke-width="3.5" stroke-dasharray="10 8" stroke-linecap="round"/>
  ${label(330, 760, "Saltmere")}
  ${label(650, 460, "The Old Mill", 18)}
  ${label(1180, 150, "Lantern Reach", 20)}
  ${label(780, 840, "The Salt Pans", 18)}
  ${label(1290, 600, "Gullhaven")}
  ${label(960, 330, "Fort Corvane", 20)}
  ${label(780, 620, "Thornwood", 24)}
  ${label(880, 235, "Greywall Mountains", 22)}
  ${label(1010, 970, "The Whispering Sea", 34)}
  <g transform="translate(1440 140)" stroke="#3a2d1f" stroke-width="2" fill="none"><circle r="46"/><path d="M0-62V62M-62 0H62" /><path d="M0-62l10 26-20 0z" fill="#3a2d1f"/><text x="-6" y="-70" font-family="Georgia, serif" font-size="18" fill="#3a2d1f" stroke="none">N</text></g>
</svg>`;
}

/** Sketch of how a salt pan works, for the research section. */
function saltPanSketch(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 460" width="800" height="460">
  <rect width="800" height="460" fill="#f6efdc"/>
  <g fill="none" stroke="#2b2620" stroke-width="2.5" stroke-linecap="round">
    <path d="M40 330h720M40 330l30 60h660l30-60"/>
    <path d="M120 330v-40h140v40M340 330v-40h140v40M560 330v-40h140v40" fill="#d8c9a6"/>
    <path d="M60 260q40-24 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0" stroke="#4f86a0"/>
    <path d="M190 280l20-60M410 280l20-60M630 280l20-60" stroke-dasharray="5 6"/>
  </g>
  <g font-family="Georgia, serif" font-style="italic" font-size="20" fill="#3a2d1f"><text x="120" y="190">1. Sea water floods the first pan</text><text x="340" y="150">2. Sun and wind draw the water off</text><text x="560" y="190">3. Salt is raked from the last pan</text></g>
</svg>`;
}

/** Cover picture for the sample book: a pale salt road running to a low sun. The title is added by the app. */
function coverArt(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1200" width="800" height="1200">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16233f"/><stop offset="0.55" stop-color="#8a4b5a"/><stop offset="1" stop-color="#e49a62"/></linearGradient>
    <linearGradient id="flat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8c9a0"/><stop offset="1" stop-color="#6d7f86"/></linearGradient>
  </defs>
  <rect width="800" height="1200" fill="url(#sky)"/>
  <circle cx="400" cy="700" r="120" fill="#f7dc9c" opacity="0.92"/>
  <rect y="700" width="800" height="500" fill="url(#flat)"/>
  <g fill="#fff6e3" opacity="0.55"><rect x="60" y="760" width="240" height="14" rx="4"/><rect x="520" y="790" width="220" height="14" rx="4"/><rect x="120" y="840" width="170" height="12" rx="4"/><rect x="560" y="880" width="190" height="12" rx="4"/></g>
  <path d="M385 700L130 1200H670L415 700Z" fill="#fbf3de" opacity="0.9"/>
  <path d="M392 700L330 1200H470L408 700Z" fill="#e9dcbc" opacity="0.8"/>
  <g fill="#10192e"><path d="M590 700V548l12-18h26l12 18v152z"/><rect x="598" y="520" width="34" height="14" rx="3"/><path d="M606 520l9-22 9 22z"/></g>
  <g fill="#f6e3a8"><rect x="608" y="548" width="14" height="22" rx="3"/></g>
  <g stroke="#10192e" stroke-width="3" fill="none" opacity="0.7" stroke-linecap="round"><path d="M120 420q14-12 28 0 14-12 28 0M250 360q10-9 20 0 10-9 20 0M640 330q12-10 24 0 12-10 24 0"/></g>
</svg>`;
}

// ---------------------------------------------------------------- characters

interface CharacterSpec {
  folder: string;
  name: string;
  aliases: string[];
  role: string;
  age: string;
  color: string;
  /** Kept for the writer's own portraits; the sample ships without any. */
  style: "long" | "short" | "hat" | "hood" | "cap" | "veil";
  skin?: string;
  summary: string;
  appearance: string;
  personality: string;
  backstory: string;
  notes: string;
  fields: { key: string; value: string }[];
  gallery?: boolean;
  doc?: { title: string; body: string };
}

const CHARACTERS: CharacterSpec[] = [
  {
    folder: "Elena Marsh",
    name: "Elena Marsh",
    aliases: ["Ellie", "the Marsh girl"],
    role: "Protagonist",
    age: "29",
    color: "#2f5d8a",
    style: "long",
    summary: "A salt-pan inspector who finds a ledger that was never meant to be read.",
    appearance: "Weather-browned, sharp-eyed, hair tied back with tarred twine. Wears her late father's coat, two sizes too big.",
    personality: "Stubborn, dryly funny, counts everything. Hates being thanked and hates owing even more.",
    backstory: "Raised in the salt pans of Saltmere after her father drowned. Learned to read tides before she learned to read books.",
    notes: "Her arc: from keeping accounts to taking sides.",
    fields: [
      { key: "Home", value: "Saltmere" },
      { key: "Carries", value: "A brass tide-gauge" },
      { key: "Fear", value: "Deep water" },
    ],
    gallery: true,
    doc: {
      title: "Voice and mannerisms",
      body: html(
        p("Short sentences. Numbers when she is nervous: she counts steps, gulls, lamps."),
        p("Never says ", "<em>please</em>", " to ", L("Isidro Voss", "the Captain"), ". Says it constantly to ", L("Old Tobin", "Tobin"), "."),
      ),
    },
  },
  {
    folder: "Isidro Voss",
    name: "Isidro Voss",
    aliases: ["Captain Voss", "Voss", "the Captain"],
    role: "Antagonist",
    age: "54",
    color: "#a33b32",
    style: "hat",
    skin: "#d9ac86",
    summary: "Harbour captain and quiet owner of half the coast. Believes order is the only kindness.",
    appearance: "Tall, immaculate, a grey beard trimmed to a line. A silver whistle on a chain.",
    personality: "Courteous to everyone and indebted to no one. Never raises his voice; never forgets a favour.",
    backstory: "Once an honest customs officer. Learned that honest men are easy to replace.",
    notes: "Every character owes him something; see the note on debt.",
    fields: [
      { key: "Home", value: "Fort Corvane" },
      { key: "Weakness", value: "His daughter's letters" },
    ],
  },
  {
    folder: "Mara Quill",
    name: "Mara Quill",
    aliases: ["Mara", "Quill"],
    role: "Cartographer and smuggler",
    age: "33",
    color: "#587a45",
    style: "cap",
    skin: "#c99870",
    summary: "Draws the only maps of the coast that are actually true, and sells the false ones to the Guild.",
    appearance: "Ink to the elbows, a charcoal smear on one cheek, a satchel of rolled vellum she will not put down.",
    personality: "Charming, evasive, generous with strangers and miserly with the truth.",
    backstory: "Trained under the Guild's mapmakers until she drew a road they wanted left off the map.",
    notes: "Her maps are the key to the Salt Road, and she knows it.",
    fields: [{ key: "Hideout", value: "The Old Mill" }],
  },
  {
    folder: "Old Tobin",
    name: "Old Tobin",
    aliases: ["Tobin", "the harbourmaster"],
    role: "Mentor",
    age: "71",
    color: "#a8801f",
    style: "short",
    skin: "#e0b890",
    summary: "Retired harbourmaster who keeps the tide tables in his head and the town's secrets in a biscuit tin.",
    appearance: "Stooped, white-whiskered, always wrapped in a blanket-coloured cardigan. Smells of pipe smoke and tar.",
    personality: "Gentle, rambling, much sharper than he lets on.",
    backstory: "Taught Elena's father to sail. Still blames himself for the night the boat did not come back.",
    notes: "Gives Elena the first clue, then pretends he forgot.",
    fields: [{ key: "Home", value: "The Harbour" }],
  },
  {
    folder: "Wren",
    name: "Wren",
    aliases: ["the stowaway"],
    role: "Ally",
    age: "12",
    color: "#7d4f7d",
    style: "hood",
    skin: "#e8c4a0",
    summary: "A stowaway child who knows every hiding place on the docks and has never once been caught.",
    appearance: "Small, quick, wrapped in a hooded coat made from two other coats.",
    personality: "Fearless in action, terrified of being left behind.",
    backstory: "Nobody knows. Wren tells a different story every time.",
    notes: "Never explain where Wren sleeps. Let the reader guess.",
    fields: [{ key: "Talent", value: "Hearing a lie" }],
  },
  {
    folder: "Sister Aldith",
    name: "Sister Aldith",
    aliases: ["Aldith"],
    role: "Informant",
    age: "46",
    color: "#2c7a72",
    style: "veil",
    skin: "#dcb592",
    summary: "Keeper of the lantern at Lantern Reach, who sees every ship that passes and writes down all of them.",
    appearance: "Pale veil, ink-stained fingers, a lantern-keeper's heavy boots.",
    personality: "Serene, precise, and ruthless about what is true.",
    backstory: "Joined the lantern order to escape a debt. Found a bigger one.",
    notes: "Her logbook can prove where the ledger's ships went.",
    fields: [{ key: "Home", value: "Lantern Reach" }],
  },
];

// ---------------------------------------------------------------- the book

export function sampleFiles(now = SAMPLE_DATE): SampleFile[] {
  const files: SampleFile[] = [];
  const add = (path: string, text: string) => files.push({ path, text });
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  add(
    "book.json",
    json({
      version: 1,
      title: SAMPLE_TITLE,
      subtitle: "A sample book to try everything out",
      author: "Sample Author",
      language: "en",
      cover: { file: ".cover-sample.svg", text: "bottom" },
      createdAt: now.toISOString(),
    }),
  );
  add(".cover-sample.svg", coverArt());

  // Manuscript
  add(
    "Manuscript/Chapter 1 - The Harbour Bell/Scene 1 - Arrival.html",
    html(
      "<h2>The Harbour Bell</h2>",
      p("The bell at ", L("The Harbour"), " rang six times, which was wrong. Elena Marsh stopped with the rake in her hands and counted the strokes again, the way she counted everything: gulls, lamps, the steps from the salt pans to the water. Six. The bell only rang six for a death or a customs inspection, and ", L("Saltmere"), " had not seen a customs inspection in years."),
      p("“Ellie!” Old Tobin was waving from the end of the quay with the blanket-coloured cardigan flapping about him like a signal flag. “Ellie, leave the pans. There’s a boat in the fog and nobody’s steering it.”"),
      p("She was already running. Her father’s coat slapped against her knees, two sizes too big and smelling of tar, and behind the coat, in the inside pocket where she had learned to keep the things she could not afford to lose, the brass tide-gauge ticked against her ribs."),
      "<hr>",
      p("The boat was a salt lighter, low and flat, and it was drifting sideways toward the pilings. There was no one at the tiller. There was no one anywhere, until Elena jumped the gap and found, wedged beneath the thwart under a coil of rope, a small, furious face."),
      p("“Don’t you tell the Captain,” said ", "<strong>Wren</strong>", "."),
    ),
  );
  add(
    "Manuscript/Chapter 1 - The Harbour Bell/Scene 2 - The Ledger.html",
    html(
      p("The ledger was under the false floor, wrapped in oilcloth and tied with a sailor’s knot that Elena recognised, because her father had taught it to her. She read the first page standing up, and the second sitting down."),
      p("Every ship that had left the ", L("Salt Coast"), " in eleven years was in those columns: its cargo, its weight, its buyer. And every buyer, in a neat clerk’s hand, was marked with the same two letters. ", "<em>I.V.</em>"),
      p("“Isidro Voss,” said Tobin quietly from the doorway. He had stopped rambling, which frightened her more than the ledger. “Put it back, Ellie. Put it back and forget the knot.”"),
      p("“Why was a lighter full of Captain Voss’s salt drifting into Saltmere with no crew?”"),
      p("Tobin took off his cap. “Because someone tried very hard to sink it.”"),
    ),
  );
  add(
    "Manuscript/Chapter 2 - Salt and Ash/Scene 1 - The Mill.html",
    html(
      p(L("The Old Mill"), " had lost its sails but not its stubbornness. It stood on the rise above the Thornwood with its door hanging open like a mouth, and inside, among the sacks and the cold ash of a fire, a woman sat drawing by lamplight."),
      p("“You’re the inspector,” said Mara Quill, without looking up. “The girl with the gauge. I wondered how long it would take you to find a reason to come here.”"),
      p("“I came about a ledger.”"),
      p("“Of course you did.” Quill turned the vellum round. It was a map of the coast, but not the one Elena knew. A thin dotted road ran from Saltmere to the Greywall Mountains, around the back of ", L("Fort Corvane"), ", where no road was supposed to be. “That,” said Mara, “is the Salt Road. And the Captain would very much like me to stop drawing it.”"),
    ),
  );
  add(
    "Manuscript/Chapter 2 - Salt and Ash/Scene 2 - A Map With Gaps.html",
    html(
      p("They argued all night. Mara wanted to sell the map, and Elena wanted to burn the ledger, and Wren, who had followed them from the quay and was pretending to be asleep among the sacks, wanted to be asked."),
      p("“There are only three people who can read both,” said Mara at last. “The ledger tells you what moved. The map tells you where. And ", L("Sister Aldith"), " can tell you when, because she writes down every ship that passes the light.”"),
      p("Elena looked at the dotted road. She looked at her father’s tide-gauge, turning it over and over in her fingers, and thought of deep water, and of owing anyone anything at all."),
      p("“Then we go north,” she said, and was surprised by how little her voice shook."),
    ),
  );
  add(
    "Manuscript/Chapter 3 - The Road North/Scene 1 - Lantern Reach.html",
    html(
      p("The lantern at ", L("Lantern Reach"), " had burned every night for two hundred years, and Sister Aldith had written down every ship it had lit. She received them in a stone room full of logbooks, serene as a held breath."),
      p("“You are very like your father,” she told Elena. “He came here once too. He also asked about the ships that did not arrive.”"),
      p("“What did you tell him?”"),
      p("“The truth. It did not help him either.” Aldith opened a logbook to a page marked with a feather. “But you have the ledger, and you have Quill’s map, and you have a child who can hear a lie. Perhaps you have a chance.”"),
      p("From the window, far below on the black water, a single light was coming up the coast. It did not belong to any ship Aldith had written down."),
    ),
  );

  // Characters
  for (const c of CHARACTERS) {
    const folder = `Characters/${c.folder}`;
    add(
      `${folder}/Character card.character.json`,
      json({
        name: c.name,
        aliases: c.aliases,
        role: c.role,
        age: c.age,
        summary: c.summary,
        appearance: c.appearance,
        personality: c.personality,
        backstory: c.backstory,
        notes: c.notes,
        color: c.color,
        highlight: true,
        gallery: c.gallery ? ["Travelling coat.svg"] : [],
        fields: c.fields,
      }),
    );
    if (c.gallery) add(`${folder}/Travelling coat.svg`, outfit(c.color));
    if (c.doc) add(`${folder}/${c.doc.title}.html`, c.doc.body);
  }

  // Places and the map
  add(
    "Places/The Harbour.html",
    html(
      p("The working heart of ", L("Saltmere"), ": a long stone quay, a bell that rings the tides, and a harbourmaster’s office with a sagging roof. Everything that leaves the ", L("Salt Coast"), " passes the bell."),
      p("People who matter here: ", L("Old Tobin"), " (who keeps the tide tables), ", L("Isidro Voss"), " (who owns the warehouses). #setting #act1"),
    ),
  );
  add(
    "Places/Saltmere.html",
    html(
      p("A town of grey stone and white salt-heaps, built where the shallow bay makes the best salt pans on the coast. Population: about eight hundred, nearly all of them related to someone who owes ", L("Isidro Voss"), " money."),
      p("Smells of brine and woodsmoke. Birthplace of ", L("Elena Marsh"), ". See ", L("The Harbour"), " and ", L("The Salt Pans"), ". #setting"),
    ),
  );
  add(
    "Places/The Salt Pans.html",
    html(p("Rows of shallow clay pans where the sea is let in, left to the sun, and raked into white pyramids. Work starts at dawn. ", L("Elena Marsh"), " has raked here since she was nine. See ", L("Salt trade history"), ". #setting")),
  );
  add(
    "Places/The Old Mill.html",
    html(p("A sail-less windmill above the Thornwood. ", L("Mara Quill"), " hides here, among sacks and half-finished maps. The door has never closed properly. #setting #act2")),
  );
  add(
    "Places/Lantern Reach.html",
    html(p("A headland with a lighthouse and a stone monastery of lantern-keepers. ", L("Sister Aldith"), " keeps the logbooks. The light has burned for two hundred years. #setting #act3")),
  );
  add(
    "Places/Fort Corvane.html",
    html(p("Captain Voss’s fortress, half customs house and half castle, standing above the dotted line of the Salt Road. No one has ever seen the inside of its cellars. #setting #danger")),
  );
  add(
    "Places/Gullhaven.html",
    html(p("A fishing village on the east coast, where the Salt Road is rumoured to end. Nothing is known for certain. #setting #open-question")),
  );
  add(`Places/Map of the Salt Coast/${SALT_COAST}`, coastMap());
  add(
    "Places/Map of the Salt Coast/Map.map.json",
    json({
      version: 1,
      image: SALT_COAST,
      pins: [
        { id: "pin-harbour", x: 0.26, y: 0.67, title: "The Harbour", text: "Where the bell rings six. Saltmere’s quay and the start of the story.", target: "The Harbour", color: "#3b82c4" },
        { id: "pin-mill", x: 0.42, y: 0.5, title: "The Old Mill", text: "Mara Quill’s hideout above the Thornwood.", target: "The Old Mill", color: "#2f9e6b" },
        { id: "pin-lantern", x: 0.725, y: 0.22, title: "Lantern Reach", text: "A lighthouse and a monastery of lantern-keepers.", target: "Lantern Reach", color: "#d68b1f" },
        { id: "pin-pans", x: 0.38, y: 0.8, title: "The Salt Pans", text: "Shallow clay pans where Elena has worked since she was nine.", target: "The Salt Pans", color: "#3b82c4" },
        { id: "pin-fort", x: 0.6, y: 0.36, title: "Fort Corvane", text: "Captain Voss’s fortress. The Salt Road runs around its back.", target: "Fort Corvane", color: "#c0392b" },
        { id: "pin-gull", x: 0.84, y: 0.58, title: "Gullhaven", text: "Where the road may end. Unknown.", target: "Gullhaven", color: "#8e5cc7" },
      ],
    }),
  );

  // Notes
  add(
    "Notes/Plot outline.html",
    html(
      "<h2>Act 1: The Ledger</h2>",
      p(L("Elena Marsh"), " finds a ledger on a drifting lighter and learns that ", L("Isidro Voss"), " has been selling salt, and something worse, off the coast for years. #plot #act1"),
      "<h2>Act 2: The Salt Road</h2>",
      p(L("Mara Quill"), " reveals a hidden route. Elena, ", L("Wren"), " and Mara travel it, hunted by the Captain’s men. See ", L("Timeline"), ". #plot #act2"),
      "<h2>Act 3: Lantern Reach</h2>",
      p(L("Sister Aldith"), "’s logbooks prove where the ships went. The final choice is Elena’s. #plot #act3"),
      p("Open threads are collected in ", L("Open questions"), ". Themes live in ", L("Themes"), "."),
    ),
  );
  add(
    "Notes/Themes.html",
    html(
      "<h2>Debt</h2>",
      p("Everyone owes ", L("Isidro Voss"), " something. The book asks what it costs to stop owing. #theme"),
      "<h2>Maps and truth</h2>",
      p("A map is an argument about the world. ", L("Mara Quill"), " draws true ones and sells false ones. #theme"),
      "<h2>Inheritance</h2>",
      p("Elena wears her father’s coat and inherits his unfinished questions. #theme"),
    ),
  );
  add(
    "Notes/Timeline.html",
    html(
      "<ul>",
      "<li>Year 0: the Guild is founded to “standardise” salt prices.</li>",
      "<li>Year 11: ", L("Elena Marsh"), "’s father drowns. Captain Voss signs the report.</li>",
      "<li>Year 29: the lighter drifts into Saltmere; ", L("Elena Marsh"), " finds the ledger.</li>",
      "<li>Year 29, three days later: ", L("Mara Quill"), " shows her the Salt Road.</li>",
      "</ul>",
      p("See the ", L("Plot outline"), ". #plot"),
    ),
  );
  add(
    "Notes/Open questions.html",
    html(
      "<ul>",
      "<li>Who was steering the lighter? #todo</li>",
      "<li>Does ", L("Old Tobin"), " know more than he says? #todo</li>",
      "<li>Where does the road really end: ", L("Gullhaven"), "? #todo #open-question</li>",
      "<li>Why does ", L("Wren"), " never sleep in the same place twice?</li>",
      "</ul>",
    ),
  );
  add(
    "Notes/Salt guild rules.html",
    html(
      "<h2>Worldbuilding: the Guild</h2>",
      p("The Salt Guild controls weights, prices and routes. Members are marked with a grey ribbon. Anyone selling salt without a stamped weight is a smuggler. Useful for ", L("Mara Quill"), "’s backstory. #worldbuilding"),
      p("Research: ", L("Salt trade history"), "."),
    ),
  );
  add(`Notes/Daily/${today}.html`, html(p("Wrote the first three scenes. Idea: the bell should ring differently each time a ship is lost. Link it to ", L("The Harbour"), ". #todo")));
  add(
    "Notes/Story board.canvas.json",
    json({
      version: 1,
      view: { x: 0, y: 0, k: 1 },
      cards: [
        { id: "c-ledger", kind: "text", x: -520, y: -250, w: 260, h: 130, text: "ACT 1: A ledger arrives on a drifting boat.\nWho wants it found?", color: "#d68b1f" },
        { id: "c-elena", kind: "page", x: -170, y: -280, w: 270, h: 190, target: "Elena Marsh" },
        { id: "c-voss", kind: "page", x: 220, y: -280, w: 270, h: 190, target: "Isidro Voss" },
        { id: "c-map", kind: "image", x: -170, y: 40, w: 420, h: 270, target: SALT_COAST },
        { id: "c-plot", kind: "page", x: 330, y: 20, w: 300, h: 230, target: "Plot outline" },
        { id: "c-q", kind: "text", x: 700, y: -250, w: 240, h: 120, text: "Open question: where does the Salt Road end? See [[Gullhaven]].", color: "#8e5cc7" },
        { id: "c-mara", kind: "page", x: -520, y: 60, w: 270, h: 190, target: "Mara Quill" },
      ],
      edges: [
        { id: "e1", from: "c-ledger", to: "c-elena" },
        { id: "e2", from: "c-elena", to: "c-voss" },
        { id: "e3", from: "c-elena", to: "c-map" },
        { id: "e4", from: "c-voss", to: "c-plot" },
        { id: "e5", from: "c-mara", to: "c-map" },
        { id: "e6", from: "c-plot", to: "c-q" },
      ],
    }),
  );

  // Research
  add(
    "Research/Salt trade history.html",
    html(
      "<h2>How salt moved</h2>",
      p("Coastal salt was traded inland on pack roads long before charters existed. Guilds later claimed the right to weigh and stamp every sack. Source: invented for this sample. #research"),
      p("See ", L("Salt pan sketch.svg", "the pan sketch"), " and ", L("The Salt Pans"), "."),
    ),
  );
  add(
    "Research/Tides and weather.html",
    html(p("Spring tides at the new and full moon; neap tides between. A lighter drifts with the ebb, so a boat found at ", L("The Harbour"), " at dawn left the open water around midnight. #research")),
  );
  add(
    "Research/Ship rigs.html",
    html(p("A salt lighter: flat-bottomed, one square sail, a long tiller. Carries about forty tons. Easy to scuttle, hard to sink on purpose. #research #act1")),
  );
  add("Research/Salt pan sketch.svg", saltPanSketch());

  // The world's calendar and history (a hidden file, shown in the Calendar and the Timeline)
  const ev = (id: string, title: string, start: object, extra: object = {}) => ({ id, title, text: "", start, color: "#6f819a", links: [] as string[], ...extra });
  add(
    ".world.json",
    json({
      version: 1,
      calendar: {
        kind: "custom",
        months: [
          { name: "Thaw", days: 30 },
          { name: "Seedfall", days: 30 },
          { name: "Brine", days: 31 },
          { name: "Highsalt", days: 31 },
          { name: "Gullmoon", days: 30 },
          { name: "Harvest", days: 30 },
          { name: "Ashing", days: 30 },
          { name: "Fogtide", days: 31 },
          { name: "Longdark", days: 32 },
        ],
        weekdays: ["Rakeday", "Netday", "Tideday", "Bellday", "Ledgerday", "Restday"],
        era: "AG",
        beforeEra: "BG",
      },
      today: { year: 29, month: 7, day: 3 },
      eras: [
        { id: "era-free", name: "The Free Coast", start: -180, end: -1, color: "#7a9470" },
        { id: "era-guild", name: "The Guild Years", start: 0, color: "#b39554" },
      ],
      events: [
        ev("w-lantern", "The lantern at Lantern Reach is first lit", { year: -171 }, { links: ["Lantern Reach"], color: "#b39554", text: "It has burned for two hundred years." }),
        ev("w-guild", "The Salt Guild is founded", { year: 0, month: 0, day: 1 }, { links: ["Salt guild rules"], color: "#b0715f", text: "To “standardise” salt prices. Every sack must now carry a stamped weight." }),
        ev("w-voss", "Isidro Voss joins the customs service", { year: 2 }, { links: ["Isidro Voss"], color: "#b0715f" }),
        ev("w-drown", "Elena’s father drowns", { year: 11, month: 8, day: 14 }, { links: ["Elena Marsh", "Old Tobin"], color: "#8c877e", text: "Captain Voss signs the report." }),
        ev("w-captain", "Voss becomes harbour captain", { year: 12, month: 2 }, { links: ["Isidro Voss", "The Harbour"], color: "#b0715f" }),
        ev("w-mara", "Mara Quill is thrown out of the Guild’s map school", { year: 21, month: 4 }, { links: ["Mara Quill"], color: "#7a9470", text: "She drew a road they wanted left off the map." }),
        ev("w-wren", "Wren is first seen on the docks", { year: 26 }, { links: ["Wren", "The Harbour"], color: "#927aa3" }),
        ev("w-bell", "The bell rings six; the lighter drifts in", { year: 29, month: 7, day: 3 }, { links: ["Elena Marsh", "Old Tobin", "Wren", "The Harbour"], color: "#6f819a", text: "Chapter 1. Elena finds Wren under the thwart." }),
        ev("w-ledger", "Elena reads the ledger", { year: 29, month: 7, day: 3 }, { links: ["Elena Marsh", "Old Tobin"], color: "#6f819a" }),
        ev("w-mill", "Mara shows Elena the Salt Road", { year: 29, month: 7, day: 6 }, { links: ["Mara Quill", "Elena Marsh", "The Old Mill"], color: "#7a9470" }),
        ev("w-road", "The journey along the Salt Road", { year: 29, month: 7, day: 7 }, { end: { year: 29, month: 7, day: 19 }, links: ["Elena Marsh", "Mara Quill", "Wren"], color: "#7a9470", text: "Hunted by the Captain’s men the whole way." }),
        ev("w-reach", "Arrival at Lantern Reach", { year: 29, month: 7, day: 20 }, { links: ["Sister Aldith", "Lantern Reach"], color: "#b39554" }),
      ],
    }),
  );

  return files;
}
