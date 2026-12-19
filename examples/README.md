# Examples

Runnable TypeScript examples demonstrating the `fate-core-js` domain model.

## Running an Example

```bash
bun examples/01-character-creation.ts
bun examples/02-fate-points-and-invokes.ts
bun examples/03-physical-conflict.ts
bun examples/04-contest-and-challenge.ts
bun examples/05-bronze-rule-and-advancement.ts
bun examples/06-recovery-and-multi-scene.ts
bun examples/07-game-creation.ts
```

## Overview

- **`01-character-creation.ts`** — Skill pyramid validation, Aspects, Stunts, derived Stress tracks, and Refresh calculation.
- **`02-fate-points-and-invokes.ts`** — PC and GM Fate Point pools, compels, hostile-invoke escrow at scene end, boosts, and free invokes.
- **`03-physical-conflict.ts`** — Multi-zone scene setup, movement barriers, turn order, Create an Advantage, Attack/Defend, hit absorption, and concessions.
- **`04-contest-and-challenge.ts`** — Multi-exchange Contests (with tie twists) and multi-goal Challenges using teamwork (`combineSkills`).
- **`05-bronze-rule-and-advancement.ts`** — Modeling hazards/structures with `createFateEntity` (the Bronze Rule) and advancing a PC across Minor, Significant, and Major milestones.
- **`06-recovery-and-multi-scene.ts`** — SRD NPC presets, `resolveWithEntity` (stunts + invokes), scene transitions (`endScene`, `startGmScene`, `startSession`), and consequence recovery (`startConsequenceRecovery` → `clearConsequence`).
- **`07-game-creation.ts`** — Six-step game creation workflow (Setting, Scale, Issues, NPCs & Locations, Skills & Stunts, Character Creation) finalizing into a runnable `SessionState`.
