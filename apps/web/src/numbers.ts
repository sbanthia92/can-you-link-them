/** Shirt numbers for the pitch, from data/numbers.json. Just for show: no link depends on them. */

/** { playerId: [clubIndex, firstSeason, lastSeason, number, ...] } */
export interface ShirtNumbers {
  clubs: string[];
  players: Record<string, number[]>;
}

/** The player's number at a club in a season, or undefined when it isn't known for sure. */
export function numberOf(
  numbers: ShirtNumbers | null | undefined,
  id: string,
  club: string,
  season: number,
): number | undefined {
  const list = numbers?.players[id];
  if (!list) return undefined;
  for (let i = 0; i < list.length; i += 4)
    if (numbers.clubs[list[i]!] === club && season >= list[i + 1]! && season <= list[i + 2]!)
      return list[i + 3];
  return undefined;
}
