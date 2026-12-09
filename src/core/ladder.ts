/** Numeric Fate ladder rating (typically `-2` Terrible through `+8` Legendary). */
export type LadderRank = number;
/** Margin of success or failure (`actorTotal - oppositionTotal`). */
export type Shifts = number;

export const LADDER_RANKS = {
  Terrible: -2,
  Poor: -1,
  Mediocre: 0,
  Average: 1,
  Fair: 2,
  Good: 3,
  Great: 4,
  Superb: 5,
  Fantastic: 6,
  Epic: 7,
  Legendary: 8,
} as const satisfies Record<string, LadderRank>;

export const LADDER_ADJECTIVES: Readonly<Record<number, string>> = {
  [-2]: "Terrible",
  [-1]: "Poor",
  0: "Mediocre",
  1: "Average",
  2: "Fair",
  3: "Good",
  4: "Great",
  5: "Superb",
  6: "Fantastic",
  7: "Epic",
  8: "Legendary",
};

export function getLadderAdjective(
  rank: LadderRank,
  customLabels?: Readonly<Record<number, string>>,
): string | undefined {
  return customLabels?.[rank] ?? LADDER_ADJECTIVES[rank];
}

export function formatSignedRank(rank: LadderRank): string {
  return rank >= 0 ? `+${rank}` : `${rank}`;
}

export function formatLadderRank(
  rank: LadderRank,
  customLabels?: Readonly<Record<number, string>>,
): string {
  const adjective = getLadderAdjective(rank, customLabels);
  const signed = formatSignedRank(rank);
  return adjective ? `${adjective} (${signed})` : signed;
}

export function computeShifts(total: LadderRank, opposition: LadderRank): Shifts {
  return total - opposition;
}
