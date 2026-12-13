# Club season-page check (rule: same senior squad at the same time)

Built 2026-12-13. 1055 clubs, 6462 season pages read.
Pairs redone: 62915 (everything API-Football did not prove linked).
API-Football facts used: 13805 player-club squad records, 35617 transfer moves.

| Result | Pairs |
|---|---:|
| Linked | 10622 |
| Not linked | 8579 |
| Unsure | 43714 |

## Moves from the old result

| Old → new | Pairs |
|---|---:|
| unsure → unsure | 34209 |
| not linked → unsure | 9505 |
| unsure → linked | 5879 |
| not linked → not linked | 5550 |
| not linked → linked | 4743 |
| unsure → not linked | 3029 |

## Why pairs stay unsure

- dates on season pages too loose: 41939
- no season pages: 1775

## Examples

**linked:** Martín Cáceres – Lionel Messi (surely at Barcelona together); Fernando Navarro – Lionel Messi (surely at Barcelona together); Neymar – Gerard Deulofeu (surely at Barcelona together); Zlatan Ibrahimović – David Villa (surely at Barcelona together); Martín Cáceres – Zlatan Ibrahimović (surely at Barcelona together); Zlatan Ibrahimović – Adriano Correia Claro (surely at Barcelona together); Ibrahim Afellay – Luis Suárez (surely at Barcelona together); Alex Song – Luis Suárez (surely at Barcelona together)

**not linked:** Malcom – Arda Turan (never at a shared club at the same time); Clément Lenglet – Wojciech Szczęsny (never at a shared club at the same time); Héctor Bellerín – Clément Lenglet (never at a shared club at the same time); Nicolás González Iglesias – Héctor Bellerín (never at a shared club at the same time); Aliaksandr Hleb – Nolito (never at a shared club at the same time); Aliaksandr Hleb – Oriol Romeu (never at a shared club at the same time); Aliaksandr Hleb – Dmytro Chyhrynskyi (never at a shared club at the same time); Francisco Trincão – Yusuf Demir (never at a shared club at the same time)

**unsure:** Juan Román Riquelme – Lionel Messi (Barcelona: dates on season pages too loose); Rüştü Reçber – Lionel Messi (Barcelona: dates on season pages too loose); Sergio García de la Fuente – Lionel Messi (Barcelona: dates on season pages too loose); Henrique – Lionel Messi (Barcelona: dates on season pages too loose); Emerson Royal – Lionel Messi (Barcelona: dates on season pages too loose); Alberto Botía – Lionel Messi (Barcelona: dates on season pages too loose); Neymar – Bojan Krkić (Barcelona: dates on season pages too loose); Javier Mascherano – Zlatan Ibrahimović (Barcelona: dates on season pages too loose)
