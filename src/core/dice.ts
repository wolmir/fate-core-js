/** Single Fate/Fudge die face (`-1`, `0`, or `+1`). */
export type FateDie = -1 | 0 | 1;
/** Four Fate dice rolled together (`4dF`), yielding `-4` to `+4`. */
export type DiceRoll = readonly [FateDie, FateDie, FateDie, FateDie];
/** Uniform random number generator returning values in `[0, 1)`. */
export type Rng = () => number;

/** Rolls a single Fate die using `rng` (defaults to `Math.random`). */
export function rollDie(rng: Rng = Math.random): FateDie {
  const value = rng();
  if (value < 1 / 3) return -1;
  if (value < 2 / 3) return 0;
  return 1;
}

/** Rolls `4dF` using `rng` (injectable for deterministic tests). */
export function roll4dF(rng: Rng = Math.random): DiceRoll {
  return [rollDie(rng), rollDie(rng), rollDie(rng), rollDie(rng)];
}

/** Sums the four faces of a `4dF` roll (`-4` to `+4`). */
export function sumRoll(roll: DiceRoll): number {
  return roll[0] + roll[1] + roll[2] + roll[3];
}

function formatDie(die: FateDie): string {
  if (die === 1) return "+";
  if (die === -1) return "-";
  return "0";
}

/** Formats a `4dF` roll as a 4-character string such as `"+-0+"`. */
export function formatDiceRoll(roll: DiceRoll): string {
  return roll.map(formatDie).join("");
}
