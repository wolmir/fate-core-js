# fate-core-js

A zero-dependency, runtime-agnostic TypeScript domain model library for the **Fate Core** tabletop RPG, built from the System Reference Document in `fate-core/`.

## Installation

```bash
npm install fate-core-js
```

Or with Bun:

```bash
bun add fate-core-js
```

## Design Principles

- **The Bronze Rule (Fate Fractal)**: Any game object (PC, NPC, Zone, Scene, Extra, Hazard) can compose Aspects, Skills, Stunts, Stress Tracks, and Consequences via `FateEntity`.
- **Immutable Transitions & Domain Events**: Pure functions return updated state and typed `Result<T, DomainError>` values rather than mutating inputs or throwing untyped exceptions.
- **Engine vs. Setting Data**: Core mechanics are setting-agnostic, with the 18 default Fate Core skills shipped in `src/presets/fate-core.ts`.

## Modules

- **`src/core/`** — `Result` / `DomainError`, Fate `LadderRank` & `Shifts`, deterministic/injectable `4dF` dice (`roll4dF`, `sumRoll`, `formatDiceRoll`).
- **`src/entities/`** — `Aspect` & `Boost` (including boost promotion), `FatePointPool` & `GmFatePool`, `SkillRatings` & pyramid/column validation, `Stunt` & Refresh rules, `StressTrack`, `ConsequenceSlot` & hit absorption, and `FateEntity` / `createCharacter`.
- **`src/resolution/`** — Four outcomes (`classifyOutcome`), `resolveOvercome`, `resolveCreateAdvantage`, `resolveAttack`, `resolveDefend`, `combineSkills` teamwork, and stunt/invoke resolution (`applyInvokes`, `resolveWithEntity`).
- **`src/play/`** — `Scene` & `Zone` movement, `ConflictState` turn order & concessions, `ContestState` exchanges & twists, `ChallengeState` goals, Minor/Significant/Major milestone advancement, `GameCreationState` six-step setup (`createGameSetup`, `finalizeGameCreation`), and `SessionState` campaign/scene orchestration (`createSession`, `beginScene`, `finishScene`).
- **`src/presets/`** — Default 18 Fate Core skills (`DEFAULT_SKILLS`, `DEFAULT_SKILL_CATALOG`), `STANDARD_PYRAMID`, and SRD NPC & mob presets (`createNamelessNpc`, `createSupportingNpc`, `createMainNpc`, `createNamelessMob`, `applyMobHit`, `splitMob`).
- **`src/extras/`** — Optional SRD Extras mechanics (`applyWeaponAndArmor`, `resolveAttackWithWeaponAndArmor`).

## Example

```ts
import {
  absorbEntityHit,
  createCharacter,
  DEFAULT_SKILL_CATALOG,
  isOk,
  resolveAttack,
  roll4dF,
} from "fate-core-js";

const cynere = createCharacter({
  id: "cynere",
  name: "Cynere",
  skills: { fight: 3, athletics: 4, physique: 2 },
});

const drisban = createCharacter({
  id: "drisban",
  name: "Drisban",
  kind: "npc",
  skills: { fight: 4, physique: 2 },
});

if (isOk(cynere) && isOk(drisban)) {
  const attack = resolveAttack(
    {
      actorId: cynere.value.id,
      skillId: "fight",
      rating: cynere.value.skills["fight"] ?? 0,
      roll: roll4dF(),
      opposition: {
        kind: "active",
        actorId: drisban.value.id,
        skillId: "fight",
        rating: drisban.value.skills["fight"] ?? 0,
        roll: roll4dF(),
      },
    },
    { catalog: DEFAULT_SKILL_CATALOG },
  );

  if (isOk(attack) && attack.value.result === "hit") {
    const afterHit = absorbEntityHit(drisban.value, {
      harmType: "physical",
      shifts: attack.value.hitShifts,
      stressBoxValue: attack.value.hitShifts,
    });
    console.log(afterHit);
  }
}
```

See [examples/README.md](examples/README.md) for more runnable examples covering character creation, Fate Points, conflicts, contests, challenges, the Bronze Rule, and consequence recovery.

## Development

```bash
bun install
bun run check
bun test
bun run build
bun run examples:check
```
