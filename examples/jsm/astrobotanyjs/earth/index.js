// Query, search and coverage helpers over the Earth taxonomy (taxonomy.js) and family tags (tags.js).
import { FAMILIES, HABITATS } from '../families/index.js'
import { ALL_GROUPS, ALIEN_GROUPS, EARTH_GROUPS, GROUPS, LEAF_SUBTYPES, SUBTYPES, walkSubtypes } from './taxonomy.js'
import { FAMILY_TAGS, NO_EARTH_COUSIN, NO_EARTH_FAMILIES } from './tags.js'

export { ALL_GROUPS, ALIEN_GROUPS, EARTH_GROUPS, GROUPS, LEAF_SUBTYPES, SUBTYPES, walkSubtypes, FAMILY_TAGS, NO_EARTH_COUSIN, NO_EARTH_FAMILIES }

/** Reverse index: leaf subtype id -> family ids in registry order. */
const BY_LEAF = new Map([...LEAF_SUBTYPES.keys()].map(id => [id, []]))
for (const [fid, tags] of Object.entries(FAMILY_TAGS)) {
  for (const t of tags) { const list = BY_LEAF.get(t); if (list) list.push(fid) }
}

/** Every leaf subtype id at or under a group id or subtype id. */
export function leafIdsOf(id) {
  if (LEAF_SUBTYPES.has(id)) return [id]
  const g = GROUPS.get(id)
  if (g) return walkSubtypes([g]).filter(e => e.leaf).map(e => e.node.id)
  const s = SUBTYPES.get(id)
  if (!s) return []
  const out = []
  const visit = n => { if (n.children?.length) n.children.forEach(visit); else out.push(n.id) }
  visit(s)
  return out
}

/** Subtype ids a family answers to. */
export const tagsOf = familyId => FAMILY_TAGS[familyId] ?? []

/** Earth subtype ids a family answers to. */
export const earthTagsOf = familyId => tagsOf(familyId).filter(id => LEAF_SUBTYPES.get(id)?.kind === 'earth')

/** Alien-only subtype ids a family answers to. */
export const alienTagsOf = familyId => tagsOf(familyId).filter(id => LEAF_SUBTYPES.get(id)?.kind === 'alien')

/** True when the family answers to at least one Earth subtype. */
export const hasEarthCousin = familyId => earthTagsOf(familyId).length > 0

/** Deduplicated top-level groups a family belongs to. */
export function groupsOf(familyId) {
  const seen = new Set(), out = []
  for (const t of tagsOf(familyId)) {
    const g = LEAF_SUBTYPES.get(t)?.group
    if (g && !seen.has(g.id)) { seen.add(g.id); out.push(g) }
  }
  return out
}

const allowFn = allowed => !allowed ? null : typeof allowed === 'function' ? allowed : id => allowed.has(id)

/** Deduplicated family ids answering a group or subtype id, optionally filtered by a Set or predicate. */
export function familiesFor(id, allowed = null) {
  const ok = allowFn(allowed), seen = new Set(), out = []
  for (const leaf of leafIdsOf(id)) {
    for (const fid of BY_LEAF.get(leaf) ?? []) {
      if (seen.has(fid) || (ok && !ok(fid))) continue
      seen.add(fid); out.push(fid)
    }
  }
  return out
}

/** Representative family id for a group or subtype thumbnail (preferring one allowed by the active filter). */
export function thumbFor(id, allowed = null) {
  const ok = allowFn(allowed), g = GROUPS.get(id)
  if (g?.thumb && (!ok || ok(g.thumb))) return g.thumb
  const first = familiesFor(id, allowed)[0]
  if (first) return first
  if (g?.thumb) return g.thumb
  return familiesFor(id)[0] ?? null
}

// Search normalisation: lowercase, strip diacritics, drop filler words like "alien" when paired with a real term.
const NOISE = new Set(['i', 'my', 'a', 'an', 'the', 'of', 'on', 'in', 'for', 'to', 'and', 'or', 'with', 'like', 'looking', 'alien', 'earth', 'some', 'something', 'kind', 'kinds', 'type', 'types', 'species', 'family', 'families', 'want', 'find', 'show', 'me'])

const clean = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const IRREGULAR = {
  fungi: 'fungus', cacti: 'cactus', mosses: 'moss', grasses: 'grass', bushes: 'bush', rushes: 'rush',
  irises: 'iris', lilies: 'lily', daisies: 'daisy', poppies: 'poppy', berries: 'berry', peonies: 'peony',
  pansies: 'pansy', cherries: 'cherry', chillies: 'chilli', jellies: 'jelly', leaves: 'leaf',
  potatoes: 'potato', tomatoes: 'tomato', lotuses: 'lotus', toruses: 'torus', aloes: 'aloe',
}

/** Light singular stem so "mushrooms", "roses", "cacti", "ferns", "kelps" all match naturally. */
function stem(w) {
  if (IRREGULAR[w]) return IRREGULAR[w]
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > 4 && /(ch|sh|ss|x|z)es$/.test(w)) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) return w.slice(0, -1)
  return w
}

function queryTokens(query) {
  const raw = clean(query).split(' ').filter(Boolean)
  if (!raw.length) return []
  const kept = raw.filter(w => !NOISE.has(w))
  return (kept.length ? kept : raw).map(stem)
}

function textBag(parts) {
  const words = clean(parts.join(' ')).split(' ').filter(Boolean)
  const set = new Set(words)
  for (const w of words) set.add(stem(w))
  return { text: words.join(' '), words: set, list: [...set] }
}

const GROUP_INDEX = ALL_GROUPS.map(g => ({
  group: g,
  title: textBag([g.name, g.short, g.id]),
  body: textBag([g.description, ...(g.keywords ?? [])]),
}))

const SUBTYPE_INDEX = [...SUBTYPES.values()].map(s => ({
  subtype: s,
  title: textBag([s.name, s.id, ...(s.examples ?? [])]),
  body: textBag([s.description, ...(s.keywords ?? []), s.group.name, s.group.short, ...(s.group.keywords ?? []), s.parent?.name ?? '']),
}))

function scoreBag(tokens, title, body) {
  let score = 0
  for (const t of tokens) {
    let best = 0
    if (title.words.has(t)) best = 8
    else if (body.words.has(t)) best = 4
    else if (t.length >= 3 && title.list.some(w => w.startsWith(t))) best = 3
    else if (t.length >= 4 && title.text.includes(t)) best = 2
    else if (t.length >= 4 && body.list.some(w => w.startsWith(t))) best = 1.5
    if (!best) return 0
    score += best
  }
  return score
}

/**
 * Plain-English search across Earth groups, subtypes and families.
 * Understands queries such as "mushroom", "alien rose", "fern", "kelp", "bolete", "black hole".
 * Returns { tokens, groups, subtypes, families } sorted by relevance.
 */
export function searchEarth(query, allowed = null, familyMap = FAMILIES) {
  const tokens = queryTokens(query)
  const ok = allowFn(allowed)
  if (!tokens.length) {
    const fids = [...familyMap.keys()].filter(id => !ok || ok(id))
    return { tokens, groups: [...ALL_GROUPS], subtypes: [...LEAF_SUBTYPES.values()], families: fids }
  }

  const groupHits = GROUP_INDEX
    .map(e => ({ item: e.group, score: scoreBag(tokens, e.title, e.body) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)

  const subtypeHits = SUBTYPE_INDEX
    .map(e => ({ item: e.subtype, score: scoreBag(tokens, e.title, e.body) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.item.leaf === b.item.leaf ? 0 : a.item.leaf ? -1 : 1))

  const famScores = new Map()
  const addScore = (fid, s) => {
    if (ok && !ok(fid)) return
    famScores.set(fid, Math.max(famScores.get(fid) ?? 0, s))
  }

  // Families tagged under matched subtypes or groups rank high.
  for (const { item, score } of subtypeHits) for (const fid of familiesFor(item.id, allowed)) addScore(fid, score + 3)
  for (const { item, score } of groupHits) for (const fid of familiesFor(item.id, allowed)) addScore(fid, score + 1.5)

  // Direct text match against each family's name, echo, nouns, habitat and description.
  for (const f of familyMap.values()) {
    if (ok && !ok(f.id)) continue
    const title = textBag([f.name, f.id, f.echo, ...(f.nouns ?? [])])
    const body = textBag([f.about, HABITATS[f.habitat] ?? f.habitat, f.kin ?? ''])
    const s = scoreBag(tokens, title, body)
    if (s > 0) addScore(f.id, s + 4)
  }

  const families = [...famScores.entries()]
    .sort((a, b) => b[1] - a[1] || (familyMap.get(a[0])?.name ?? a[0]).localeCompare(familyMap.get(b[0])?.name ?? b[0]))
    .map(([id]) => id)

  return {
    tokens,
    groups: groupHits.map(x => x.item),
    subtypes: subtypeHits.map(x => x.item),
    families,
  }
}

/**
 * Compute full coverage across every Earth and alien group and leaf subtype.
 * Separates uncovered Earth leaf subtypes into gaps-fungi, gaps-flora and gaps-other.
 */
export function coverageReport(familyMap = FAMILIES) {
  const gaps = { 'gaps-fungi': [], 'gaps-flora': [], 'gaps-other': [] }
  const groups = ALL_GROUPS.map(group => {
    const entries = walkSubtypes([group])
    const leaves = entries.filter(e => e.leaf).map(e => {
      const fids = familiesFor(e.node.id).filter(id => familyMap.has(id))
      const row = { id: e.node.id, name: e.node.name, description: e.node.description, examples: e.node.examples, parentId: e.parent?.id ?? null, parentName: e.parent?.name ?? null, families: fids }
      if (!fids.length && group.gapBucket) gaps[group.gapBucket].push({ ...row, groupId: group.id, groupName: group.name })
      return row
    })
    const allFids = familiesFor(group.id).filter(id => familyMap.has(id))
    const covered = leaves.filter(l => l.families.length > 0).length
    return {
      id: group.id, name: group.name, short: group.short, kind: group.kind, gapBucket: group.gapBucket,
      description: group.description, families: allFids, leaves,
      totalSubtypes: leaves.length, coveredSubtypes: covered, uncoveredSubtypes: leaves.length - covered,
    }
  })

  const earthGroups = groups.filter(g => g.kind === 'earth')
  const totalEarthSubtypes = earthGroups.reduce((n, g) => n + g.totalSubtypes, 0)
  const coveredEarthSubtypes = earthGroups.reduce((n, g) => n + g.coveredSubtypes, 0)
  const untagged = [...familyMap.keys()].filter(id => !tagsOf(id).length)
  const noEarth = [...familyMap.keys()].filter(id => !hasEarthCousin(id))

  return {
    totalFamilies: familyMap.size,
    earthCousinFamilies: familyMap.size - noEarth.length,
    noEarthFamilies: noEarth,
    untaggedFamilies: untagged,
    totalEarthSubtypes,
    coveredEarthSubtypes,
    uncoveredEarthSubtypes: totalEarthSubtypes - coveredEarthSubtypes,
    groups,
    gaps,
  }
}
