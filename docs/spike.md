# M1 data spike: results

> **History only.** These are the first data tests, from Dec 11-12, 2026. The rule, numbers and commands below are no
> longer used, and that code has been removed. For today's rule see [plan.md](plan.md), and
> for today's numbers see [season-rule-report.md](../pipeline/review/season-rule-report.md).

## Top 5,000 (Dec 12, 2026)

Top 5,000 footballers by fame (football biography infobox with clubs). Build:
`pnpm --filter @cylt/pipeline links` writes `pipeline/raw/links.json.gz`: players with
club history, birth, nationality, position, plus linked and unsure pairs. Any pair not
listed is not linked.

| | Count |
| --- | ---: |
| Players kept (one connected group) | 4,945 |
| Players dropped (no sure link; mostly managers) | 55 |
| Linked pairs | 146,265 |
| Unsure pairs (never count) | 90,084 |
| Not linked | all other pairs |

A full shared season is unsure when loans away (either player) could cover every
shared year. Years with an unknown part ("2005–?") are dropped.

## Top 200 (Dec 11, 2026)

Dec 11, 2026. Top 200 players by fame, clubs and years from English Wikipedia.

## Link rule

A link counts only if proven: a full shared season, or exact dates that overlap.
Unproven pairs never count.

## Pairs among the top 200

| Pairs | Count |
| --- | ---: |
| Share a full season (proven) | 1,902 |
| Share only one calendar year | 494 |
| ... proven by season-page transfer dates | 52 |
| ... ruled out by transfer dates | 66 |
| ... still unproven after dates | 376 |

The 376 were then checked by hand (`pipeline/review/one-year-pairs.csv`, Dec 11, 2026):
95 confirmed teammates, 254 confirmed not, 27 marked unconfirmed. Unconfirmed rows stay
unproven and never count. Final one-year pairs: 147 linked, 320 not linked, 27 unproven.

Season pages: 286 of 511 titles exist; 160 have dated transfer rows.
Run `pnpm --filter @cylt/pipeline seasons` to reproduce (data from the Data seasons job).

## Notes

- Strict reading: latest arrival and earliest departure in that year. A loan away that year
  or same-month moves leave a pair unproven.
- Month mentions in article text are not used as proof; they are too noisy.
