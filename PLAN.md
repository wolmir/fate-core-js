# Fate Core TypeScript Domain Model — Plan & Progress

A zero-dependency, runtime-agnostic TypeScript domain model library for the **Fate Core** tabletop RPG (based on the SRD in `fate-core/`).

## Design Principles

- **The Bronze Rule (Fate Fractal)**: Anything in the game world (PC, NPC, Zone, Scene, Vehicle, Organization, Hazard) can compose Aspects, Skills, Stunts, Stress Tracks, and Consequences.
- **Immutable State + Domain Events**: State transitions return `{ state, events }` without mutating inputs.
- **Explicit `Result<T, DomainError>`**: Rule violations return typed errors rather than throwing untyped exceptions.
- **Engine vs. Setting Data**: Keep mechanics setting-agnostic and ship Fate Core SRD defaults (e.g., the 18 default skills) as presets.

---

## Completed

### Step 1: Project & Tooling Cleanup
- [x] Removed `vitest`, `vitest.config.ts`, `@types/node`, and the root `index.ts` placeholder.
- [x] Configured `package.json` entrypoints (`main`, `module`, `types`, `exports`) to `./src/index.ts` and added `test` / `test:check` / `typecheck` scripts.
- [x] Tightened `tsconfig.json` (`types: ["bun"]`, `noUnusedLocals`, `noUnusedParameters`).
- [x] Updated `README.md`.

### Step 2: Core Primitives (`src/core/`)
- [x] `src/core/result.ts` — `Result<T, E>`, `DomainError`, `ok`, `err`, `isOk`, `isErr`, `mapResult`.
- [x] `src/core/ladder.ts` — `LadderRank`, `Shifts`, `LADDER_RANKS` (`-2` Terrible to `+8` Legendary), formatting helpers, `computeShifts`.
- [x] `src/core/dice.ts` — `FateDie`, `DiceRoll`, `rollDie`, `roll4dF` (injectable RNG), `sumRoll`, `formatDiceRoll`.
- [x] Unit tests (`result.test.ts`, `ladder.test.ts`, `dice.test.ts`) passing with `bun check && bun test`.

### Step 3: Aspects & Fate Point Economy (`src/entities/`)
- [x] `src/entities/aspects.ts` — `Aspect`, `Boost`, free invoke helpers, and `promoteBoostToAspect`.
- [x] `src/entities/fate-points.ts` — `FatePointPool` (refresh floor of 1, spend/compel, end-of-scene hostile-invoke escrow, concession, session vs. scenario resets) and `GmFatePool` (1 per PC + carry-over).
- [x] Unit tests (`aspects.test.ts`, `fate-points.test.ts`) passing with `bun check && bun test`.

### Step 4: Skills & Stunts (`src/entities/`, `src/presets/`)
- [x] `src/entities/skills.ts` — `SkillDefinition` (allowed actions, optional stress/consequence bonuses), `SkillRatings` map (untrained defaults to Mediocre `+0`), and character-creation skill pyramid / column validation.
- [x] `src/entities/stunts.ts` — `Stunt` model, Refresh cost calculation (first 3 stunts free, additional stunts cost 1 Refresh down to min 1 Refresh), and stunt modifiers/hooks.
- [x] `src/presets/fate-core.ts` — Default 18 Fate Core skills (`Athletics` through `Will`) and standard character creation rules.
- [x] Unit tests (`skills.test.ts`, `stunts.test.ts`, `fate-core.test.ts`) passing with `bun check && bun test`.

### Step 5: Stress & Consequences (`src/entities/`)
- [x] `src/entities/stress.ts` — `StressTrack` (physical, mental, or custom tracks like wealth), dynamic box counts from skills/stunts, marking/clearing boxes.
- [x] `src/entities/consequences.ts` — `ConsequenceSlot` (`mild` = 2, `moderate` = 4, `severe` = 6, plus skill-granted restricted mild slots), creating the associated `Aspect` with a free invoke, and recovery states (`active` → `recovering` → `cleared`).
- [x] Hit-absorption solver/validator: validate stress box + consequence combinations against incoming `Shifts`, or determine **Taken Out**.
- [x] Unit tests (`stress.test.ts`, `consequences.test.ts`) passing with `bun check && bun test`.

### Step 6: Composable Entity (`src/entities/entity.ts`)
- [x] `FateEntity` combining Aspects, Fate Points (optional), Skills, Stunts, Stress Tracks, and Consequences under the Bronze Rule.
- [x] Unit tests (`entity.test.ts`) passing with `bun check && bun test`.

### Step 7: Actions, Outcomes & Resolution (`src/resolution/`)
- [x] `src/resolution/actions.ts` — `Overcome`, `CreateAdvantage`, `Attack`, `Defend`.
- [x] `src/resolution/outcomes.ts` — `Fail`, `Tie`, `Succeed` (+1–2), `SucceedWithStyle` (+3+).
- [x] `src/resolution/resolve.ts` — Pure 4×4 Action × Outcome resolution engine (active/passive opposition, invokes/free invokes, boosts, no stacked effects).
- [x] `src/resolution/teamwork.ts` — Skilled helpers (`+1` each) and group rolls.
- [x] Unit tests (`outcomes.test.ts`, `resolve.test.ts`, `teamwork.test.ts`) passing with `bun check && bun test`.

### Step 8: Play Structures & Advancement (`src/play/`)
- [x] `src/play/scene.ts` — Zones, zone connections/barriers, scene aspects.
- [x] `src/play/conflict.ts` — Exchanges, turn order (physical/mental initiative), Conceding vs. Taken Out.
- [x] `src/play/contest.ts` — Victory points and ties causing twists.
- [x] `src/play/challenge.ts` — Multi-skill linked overcome rolls.
- [x] `src/play/advancement.ts` — Minor, Significant, and Major milestones.
- [x] Unit tests (`scene.test.ts`, `conflict.test.ts`, `contest.test.ts`, `challenge.test.ts`, `advancement.test.ts`) passing with `bun check && bun test`.

### Step 9: Examples, Packaging, Build & CI
- [x] `examples/` — 6 runnable TypeScript examples (`01-character-creation.ts` through `06-recovery-and-multi-scene.ts`) and `examples/README.md`.
- [x] `tsconfig.build.json` & `package.json` — Built ESM + `.d.ts` output in `dist/`, `build`, `check`, `examples:check`, and `prepublishOnly` scripts.
- [x] `.github/workflows/ci.yml` — Runs `bun install --frozen-lockfile`, `bun run check`, `bun test`, `bun run build`, and `bun run examples:check`.

### Step 10: Stunt & Invoke Integration (`src/resolution/invokes.ts`)
- [x] `resolveSkillForAction`, `getStuntBonus`, `applyInvokes` (free invokes, Fate Points, boosts, duplicate paid-invoke guard), and `resolveWithEntity`.
- [x] Unit tests (`invokes.test.ts`) and `src/index.ts` exports.

### Step 11: SRD NPC Presets & Mobs (`src/presets/npcs.ts`)
- [x] `createNamelessNpc` (`average`, `fair`, `good`), `createSupportingNpc` (column validation + mild/moderate consequences), and `createMainNpc`.
- [x] `createNamelessMob`, `getMobSkillRating`, `applyMobHit` (sequential overflow), and `splitMob`.
- [x] Unit tests (`npcs.test.ts`) and `src/index.ts` exports.

### Step 12: Session & Campaign Orchestrator (`src/play/session.ts`)
- [x] `SessionState`, `createSession`, `beginScene`, `finishScene`, `advanceToNextSession`, `startNewScenario`, `getSessionEntity`, `updateSessionEntity`, `setActivePlay`, `serializeSession`, and `deserializeSession`.
- [x] Unit tests (`session.test.ts`) and `src/index.ts` exports.

### Step 13: Weapon & Armor Ratings (Extras Mechanics) — `src/extras/weapon-armor.ts`
Based on `fate-core/more-examples-extras.md` ("Weapon and Armor Ratings"):
- [x] Add additive `applyWeaponAndArmor` and `resolveAttackWithWeaponAndArmor` helpers in `src/extras/weapon-armor.ts` without modifying core resolution/entity modules.
- [x] Enforce SRD rules:
  - **On a tie**: If `weaponRating > 0`, a tie counts as a hit (`weaponRating` base shifts before armor) instead of just a boost.
  - **On a hit**: `effectiveShifts = rawShifts + weaponRating - armorRating`.
  - **Armor reduction to `<= 0`**: If an attack hits (or ties with a weapon) and `effectiveShifts <= 0`, no stress/harm is dealt, and the attacker gets a `Boost` instead.
- [x] Add unit tests (`weapon-armor.test.ts`, including `Weapon:4` tie taking out 4 Average nameless NPCs via `applyMobHit`, and `Armor` reducing shifts to `<= 0` yielding a boost) and re-export from `src/index.ts`.

### Step 14: Docs Sync (`README.md` & `CLAUDE.md`)
- [x] Mention `src/play/session.ts`, `src/extras/weapon-armor.ts`, and the mob helpers (`createNamelessMob`, `applyMobHit`, `splitMob`) in `README.md` and `CLAUDE.md`.

### Step 15: JSDoc & Release Dry-Run
- [x] Add concise JSDoc comments to key public APIs for IDE hover docs.
- [x] Run `bun run check && bun test && bun run build && bun run examples:check && bun pm pack --dry-run` to verify the `v0.1.0` tarball.
