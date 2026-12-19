Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun check` instead of `tsc --noEmit`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`

## Project Structure

- `fate-core/` — Fate Core System Reference Document (SRD) markdown files (`fate-core/index.md` is the entry point). Use this as the authoritative rules reference.
- `PLAN.md` — Architecture principles, completed milestones, and module roadmap.
- `src/index.ts` — Public library barrel exporting all modules.
- `src/core/` — `result.ts`, `ladder.ts`, `dice.ts`.
- `src/entities/` — `aspects.ts`, `fate-points.ts`, `skills.ts`, `stunts.ts`, `stress.ts`, `consequences.ts`, `entity.ts`.
- `src/resolution/` — `outcomes.ts`, `actions.ts`, `resolve.ts`, `teamwork.ts`, `invokes.ts`.
- `src/play/` — `scene.ts`, `conflict.ts`, `contest.ts`, `challenge.ts`, `advancement.ts`, `session.ts`, `game-creation.ts`.
- `src/presets/` — `fate-core.ts` (default 18 skills and standard skill pyramid), `npcs.ts` (SRD Nameless, Supporting, Main NPCs, and Nameless Mob helpers).
- `src/extras/` — `weapon-armor.ts` (optional Weapon & Armor rating extras).
- `examples/` — Runnable TypeScript examples (`bun run examples:check`).

## Library Conventions

- **Runtime-agnostic `src/`**: Keep `src/` free of `bun:*` or `node:*` imports and runtime dependencies so the domain model works in Bun, Node, Deno, and browsers. (`bun:test` is used in `*.test.ts` files only.)
- **Immutable & pure**: State transitions must not mutate inputs; return `Result<T, DomainError>` for rule violations and `{ state, events }` where domain events apply.
- **TypeScript strictness**: `tsconfig.json` enables `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax` (always use `import type` for type-only imports), `noUnusedLocals`, and `noUnusedParameters`.
- **Public exports**: Re-export new public types and functions from `src/index.ts`.

## Testing & Type Checking

Run before finishing changes:

```bash
bun run check && bun test && bun run build && bun run examples:check
```

Tests live alongside source files (`*.test.ts`) using `bun:test` with deterministic inputs (e.g., injectable `Rng` for `roll4dF`).
