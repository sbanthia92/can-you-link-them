/** SPARQL query builders for the Wikidata pull. Pure functions, no network. */

export const FOOTBALLER = "Q937857"; // occupation: association football player
export const MALE = "Q6581097";

/** Players with enough Wikipedia pages, born in [fromYear, toYear). */
export function playersQuery(fromYear: number, toYear: number, minSitelinks: number): string {
  return `SELECT ?p ?n ?birth WHERE {
  ?p wdt:P106 wd:${FOOTBALLER};
     wdt:P21 wd:${MALE};
     wikibase:sitelinks ?n;
     wdt:P569 ?birth.
  FILTER(?n >= ${minSitelinks})
  FILTER(?birth >= "${fromYear}-01-01T00:00:00Z"^^xsd:dateTime && ?birth < "${toYear}-01-01T00:00:00Z"^^xsd:dateTime)
}`;
}

function values(ids: string[]): string {
  return ids.map((id) => `wd:${id}`).join(" ");
}

/** Name, nationality and position for a batch of players. */
export function playerDetailsQuery(ids: string[]): string {
  // English label, else the multilingual ("mul") label Wikidata now uses for many names.
  return `SELECT ?p (SAMPLE(COALESCE(?en, ?mul)) AS ?name) (SAMPLE(?nat) AS ?sportCountry) (SAMPLE(?cit) AS ?citizenship) (SAMPLE(?pos) AS ?position) WHERE {
  VALUES ?p { ${values(ids)} }
  OPTIONAL { ?p rdfs:label ?en. FILTER(LANG(?en) = "en") }
  OPTIONAL { ?p rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
  OPTIONAL { ?p wdt:P1532 ?natSport. ?natSport rdfs:label ?nat. FILTER(LANG(?nat) = "en") }
  OPTIONAL { ?p wdt:P27 ?citItem. ?citItem rdfs:label ?cit. FILTER(LANG(?cit) = "en") }
  OPTIONAL { ?p wdt:P413 ?posItem. ?posItem rdfs:label ?pos. FILTER(LANG(?pos) = "en") }
}
GROUP BY ?p`;
}

/**
 * Every member-of-sports-team (P54) statement for a batch of players, with
 * start/end dates and their precision (9 = year, 10 = month, 11 = day).
 */
export function stintsQuery(ids: string[]): string {
  return `SELECT ?p ?st ?team ?start ?startP ?end ?endP ?acq WHERE {
  VALUES ?p { ${values(ids)} }
  ?p p:P54 ?st.
  ?st ps:P54 ?team.
  OPTIONAL { ?st pqv:P580 ?sv. ?sv wikibase:timeValue ?start; wikibase:timePrecision ?startP. }
  OPTIONAL { ?st pqv:P582 ?ev. ?ev wikibase:timeValue ?end; wikibase:timePrecision ?endP. }
  OPTIONAL { ?st pq:P1642 ?acq. }
}`;
}

/** Name, types, leagues, country and rename links for a batch of teams. */
export function teamsQuery(ids: string[]): string {
  const ids2 = (v: string) =>
    `GROUP_CONCAT(DISTINCT STRAFTER(STR(?${v}), "entity/"); separator="|")`;
  return `SELECT ?team (SAMPLE(?label) AS ?name) (SAMPLE(?n) AS ?sitelinks)
  (${ids2("type")} AS ?types) (${ids2("league")} AS ?leagues) (${ids2("country")} AS ?countries)
  (${ids2("partOf")} AS ?partOfs) (${ids2("replaces")} AS ?replacesAll) (${ids2("replacedBy")} AS ?replacedByAll)
WHERE {
  VALUES ?team { ${values(ids)} }
  OPTIONAL { ?team rdfs:label ?label. FILTER(LANG(?label) = "en") }
  OPTIONAL { ?team wikibase:sitelinks ?n. }
  OPTIONAL { ?team wdt:P31 ?type. }
  OPTIONAL { ?team wdt:P118 ?league. }
  OPTIONAL { ?team wdt:P17 ?country. }
  OPTIONAL { ?team wdt:P361 ?partOf. }
  OPTIONAL { ?team wdt:P1365 ?replaces. }
  OPTIONAL { ?team wdt:P1366 ?replacedBy. }
}
GROUP BY ?team`;
}
