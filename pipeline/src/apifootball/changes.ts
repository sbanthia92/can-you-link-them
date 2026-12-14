/**
 * What changed between two builds of season-links.json.gz: players added and removed,
 * and how many links were added and removed. Written to review/changes.md every run.
 */
export type PlayerRow = [qid: string, name: string, sitelinks: number];
export type LinkRow = [a: string, b: string, club: string, firstSeason: number];
export interface Build {
  players: PlayerRow[];
  links: LinkRow[];
}

export interface Changes {
  added: { qid: string; name: string; sitelinks: number; clubs: string[] }[];
  removed: { qid: string; name: string }[];
  linksAdded: number;
  linksRemoved: number;
}

const key = (l: LinkRow) => (l[0] < l[1] ? `${l[0]}|${l[1]}` : `${l[1]}|${l[0]}`);

export function diffBuilds(prev: Build | null, next: Build): Changes {
  const before = new Set((prev?.players ?? []).map((p) => p[0]));
  const after = new Set(next.players.map((p) => p[0]));
  const clubs = new Map<string, Set<string>>();
  for (const [a, b, club] of next.links)
    for (const q of [a, b]) if (!before.has(q)) clubs.set(q, (clubs.get(q) ?? new Set()).add(club));
  const added = next.players
    .filter((p) => !before.has(p[0]))
    .sort((x, y) => y[2] - x[2])
    .map(([qid, name, sitelinks]) => ({
      qid,
      name,
      sitelinks,
      clubs: [...(clubs.get(qid) ?? [])].sort(),
    }));
  const removed = (prev?.players ?? [])
    .filter((p) => !after.has(p[0]))
    .map(([qid, name]) => ({ qid, name }));
  const oldLinks = new Set((prev?.links ?? []).map(key));
  const newLinks = new Set(next.links.map(key));
  let linksAdded = 0;
  for (const k of newLinks) if (!oldLinks.has(k)) linksAdded++;
  let linksRemoved = 0;
  for (const k of oldLinks) if (!newLinks.has(k)) linksRemoved++;
  return { added, removed, linksAdded, linksRemoved };
}

/** The changes as Markdown, most famous new players first. */
export function changesMarkdown(c: Changes, built: string): string {
  const lines = [
    `# Teammates data: changes in the run of ${built}`,
    "",
    `- Players added: ${c.added.length}; removed: ${c.removed.length}`,
    `- Links added: ${c.linksAdded}; removed: ${c.linksRemoved}`,
    "",
    "## Players added",
    "",
    ...(c.added.length
      ? c.added.map(
          (p) =>
            `- ${p.name} (${p.qid}, ${p.sitelinks} languages)${p.clubs.length ? `: ${p.clubs.join(", ")}` : ""}`,
        )
      : ["None."]),
    "",
    "## Players removed",
    "",
    ...(c.removed.length ? c.removed.map((p) => `- ${p.name} (${p.qid})`) : ["None."]),
  ];
  return lines.join("\n") + "\n";
}
