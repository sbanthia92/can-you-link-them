import { loadPack, type PackFile } from "./pack";
import type { Puzzle } from "./puzzle";

/**
 * Small test pack. Answers from S to E with 3 in between:
 *   S-A1-M1-C1-E (Chelsea, Juventus, Inter, Arsenal) and S-A2-M2-C2-E.
 * S-X-C2-E is the shortest answer (2 in between). Lone has no teammates.
 */
export const file: PackFile = {
  meta: { built: "2026-12-14", rule: "test", source: "test" },
  players: [
    ["S", "Start Man", 100],
    ["E", "End Man", 90],
    ["A1", "Martin Ødegaard", 80],
    ["A2", "Alan Two", 70],
    ["M1", "Mid One", 60],
    ["M2", "Mid Two", 50],
    ["C1", "Carl One", 40],
    ["C2", "Carl Two", 30],
    ["X", "Xavi Short", 20],
    ["L", "Lone Wolf", 10],
  ],
  links: [
    ["S", "A1", "Chelsea", 2010],
    ["A1", "M1", "Juventus", 2012],
    ["M1", "C1", "Inter", 2015],
    ["C1", "E", "Arsenal", 2019],
    ["S", "A2", "Lyon", 2011],
    ["A2", "M2", "Porto", 2013],
    ["M2", "C2", "Ajax", 2016],
    ["C2", "E", "Roma", 2020],
    ["S", "X", "Milan", 2010],
    ["X", "C2", "Milan", 2010],
  ],
};

export const pack = loadPack(file);
export const puzzle: Puzzle = { number: 7, date: "2026-12-14", start: "S", end: "E" };
