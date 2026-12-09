import {
  DEFAULT_PYRAMID,
  type SkillCatalog,
  type SkillDefinition,
  type SkillPyramid,
} from "../entities/skills";

/** Standard Fate Core starting skill pyramid (one +4, two +3, three +2, four +1). */
export const STANDARD_PYRAMID: SkillPyramid = DEFAULT_PYRAMID;

/** The 18 default Fate Core SRD skills. */
export const DEFAULT_SKILLS: readonly SkillDefinition[] = [
  {
    id: "athletics",
    name: "Athletics",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "burglary",
    name: "Burglary",
    allowedActions: ["overcome", "create-advantage"],
    usableUntrained: true,
  },
  {
    id: "contacts",
    name: "Contacts",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "crafts",
    name: "Crafts",
    allowedActions: ["overcome", "create-advantage"],
    usableUntrained: true,
  },
  {
    id: "deceive",
    name: "Deceive",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "drive",
    name: "Drive",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "empathy",
    name: "Empathy",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "fight",
    name: "Fight",
    allowedActions: ["overcome", "create-advantage", "attack", "defend"],
    usableUntrained: true,
  },
  {
    id: "investigate",
    name: "Investigate",
    allowedActions: ["overcome", "create-advantage"],
    usableUntrained: true,
  },
  {
    id: "lore",
    name: "Lore",
    allowedActions: ["overcome", "create-advantage"],
    usableUntrained: true,
  },
  {
    id: "notice",
    name: "Notice",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "physique",
    name: "Physique",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
    stressBonus: { trackId: "physical" },
  },
  {
    id: "provoke",
    name: "Provoke",
    allowedActions: ["overcome", "create-advantage", "attack"],
    usableUntrained: true,
  },
  {
    id: "rapport",
    name: "Rapport",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "resources",
    name: "Resources",
    allowedActions: ["overcome", "create-advantage"],
    usableUntrained: true,
  },
  {
    id: "shoot",
    name: "Shoot",
    allowedActions: ["overcome", "create-advantage", "attack"],
    usableUntrained: true,
  },
  {
    id: "stealth",
    name: "Stealth",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
  },
  {
    id: "will",
    name: "Will",
    allowedActions: ["overcome", "create-advantage", "defend"],
    usableUntrained: true,
    stressBonus: { trackId: "mental" },
  },
];

/** Lookup map of the 18 default Fate Core SRD skills keyed by `SkillId`. */
export const DEFAULT_SKILL_CATALOG: SkillCatalog = Object.fromEntries(
  DEFAULT_SKILLS.map((skill) => [skill.id, skill]),
);
