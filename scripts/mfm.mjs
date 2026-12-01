// Read units and points from the 11th Edition Munitorum Field Manual site.
// Used by scripts/sync_mfm_points.mjs.
//
// Each faction page only lists Legends units when the `isLegendsDisplayed`
// cookie is set (the site's "Show Legends" toggle), so every request sends it.

import * as cheerio from 'cheerio';

const BASE = 'https://mfm.warhammer-community.com/en/';

// Site slug -> faction name as stored in unit_points.
export const FACTIONS = {
  'adepta-sororitas': 'Adepta Sororitas',
  'adeptus-custodes': 'Adeptus Custodes',
  'adeptus-mechanicus': 'Adeptus Mechanicus',
  'aeldari': 'Aeldari',
  'astra-militarum': 'Astra Militarum',
  'black-templars': 'Black Templars',
  'blood-angels': 'Blood Angels',
  'chaos-daemons': 'Chaos Daemons',
  'chaos-knights': 'Chaos Knights',
  'chaos-space-marines': 'Chaos Space Marines',
  'chaos-titan-legions': 'Chaos Titan Legions',
  'dark-angels': 'Dark Angels',
  'death-guard': 'Death Guard',
  'deathwatch': 'Deathwatch',
  'drukhari': 'Drukhari',
  'emperors-children': "Emperor's Children",
  'genestealer-cults': 'Genestealer Cults',
  'grey-knights': 'Grey Knights',
  'imperial-agents': 'Agents of the Imperium',
  'imperial-knights': 'Imperial Knights',
  'leagues-of-votann': 'Leagues of Votann',
  'necrons': 'Necrons',
  'orks': 'Orks',
  'space-marines': 'Space Marines',
  'space-wolves': 'Space Wolves',
  'tau-empire': "T'au Empire",
  'thousand-sons': 'Thousand Sons',
  'titan-legions': 'Titan Legions',
  'tyranids': 'Tyranids',
  'world-eaters': 'World Eaters',
};

const CARD = 'div.flex.flex-col.space-y-1.m-1';

// Same rule the existing registry names were cased with.
export function titleCase(str) {
  const exceptions = ['with', 'and', 'of', 'the', 'in', 'on', 'a', 'an', 'for'];
  return str.split(' ').map((word, i) => {
    const lower = word.toLowerCase();
    if (i !== 0 && exceptions.includes(lower)) return lower;
    return word.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ');
}

// Names the generic rule gets wrong: apostrophised T'au/Eldar names, weapon
// designations and hyphenated ranks. Keyed by the rule's output.
export const NAME_FIXES = {
  '‘iron Hand’ Straken': '‘Iron Hand’ Straken',
  'Tx42 Piranha': 'TX42 Piranha',
  'Xv9 Hazard Battlesuits': 'XV9 Hazard Battlesuits',
  'Aun’shi': 'Aun’Shi',
  'Aun’va': 'Aun’Va',
  'Shas’o R’alai': 'Shas’O R’alai',
  'Brother-captain Stern': 'Brother-Captain Stern',
  'Lion El’jonson': 'Lion El’Jonson',
  'Ax-1-0 Tiger Shark': 'AX-1-0 Tiger Shark',
};

export const unitName = raw => NAME_FIXES[titleCase(raw)] ?? titleCase(raw);

export async function fetchPage(slug) {
  const res = await fetch(BASE + slug, {
    headers: { 'User-Agent': 'Mozilla/5.0', Cookie: 'isLegendsDisplayed=true; NEXT_LOCALE=en' },
  });
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  return res.text();
}

/** Every unit card on a page, tagged with the h3 section it sits under. */
export function parseUnits(html) {
  const $ = cheerio.load(html);

  // Points are streamed in later as Suspense chunks; splice them into place.
  $('script').each((_, el) => {
    const m = ($(el).html() || '').match(/\$RS\("([^"]+)","([^"]+)"\)/);
    if (!m) return;
    const source = $(`[id="${m[1]}"]`).html();
    const target = $(`[id="${m[2]}"]`);
    if (source && target.length) target.replaceWith(source);
  });

  const units = [];
  const seen = new Set();
  let section = null;
  // A multi-selector returns matches in document order, so the last h3 seen
  // is the section a card belongs to however deeply either is nested.
  $(`h3, ${CARD}`).each((_, el) => {
    const $el = $(el);
    if (el.tagName === 'h3') { section = $el.text().trim(); return; }

    const name = $el.find('div.bg-slate-500').first().text().trim();
    if (!name || seen.has(name)) return;

    const costTiers = [];
    const wargearOptions = [];
    $el.find('div.space-y-1').each((_, block) => {
      const $block = $(block);
      const header = $block.find('div.bg-slate-200').first().text().trim();
      const rows = $block.find('ul.leaders li').map((_, li) => {
        const spans = $(li).find('span');
        return spans.length >= 2 ? [[$(spans[0]).text().trim(), $(spans[1]).text().trim()]] : [];
      }).get();

      if (header.includes('WARGEAR OPTIONS')) {
        for (const [label, pts] of rows) {
          const points = parseInt(pts.replace(/[^0-9]/g, ''), 10);
          if (label && points) wargearOptions.push({ name: label, points });
        }
      } else if (header.includes('UNIT COSTS') || header.includes('UNITS COST')) {
        const escalation = header.match(/YOUR (\d+(?:ST|ND|RD|TH)) ?\+/)?.[1].toLowerCase().concat('+') ?? null;
        for (const [label, pts] of rows) {
          const models = parseInt(label.replace(/[^0-9]/g, ''), 10) || 1;
          const points = parseInt(pts.replace(/[^0-9]/g, ''), 10);
          if (!Number.isNaN(points)) costTiers.push({ models, points, escalation });
        }
      }
    });

    if (costTiers.length === 0) return;
    seen.add(name);
    units.push({ section, name, costTiers, wargearOptions });
  });
  return units;
}
