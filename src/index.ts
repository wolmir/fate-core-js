export {
  type DomainError,
  type Result,
  ok,
  err,
  isOk,
  isErr,
  mapResult,
} from "./core/result";

export {
  type LadderRank,
  type Shifts,
  LADDER_RANKS,
  LADDER_ADJECTIVES,
  getLadderAdjective,
  formatSignedRank,
  formatLadderRank,
  computeShifts,
} from "./core/ladder";

export {
  type FateDie,
  type DiceRoll,
  type Rng,
  rollDie,
  roll4dF,
  sumRoll,
  formatDiceRoll,
} from "./core/dice";

export {
  type EntityId,
  type AspectId,
  type BoostId,
  type AspectKind,
  type CharacterAspectRole,
  type Aspect,
  type Boost,
  type AspectError,
  type CreateAspectInput,
  type CreateBoostInput,
  type PromoteBoostInput,
  createAspect,
  addFreeInvokes,
  consumeFreeInvoke,
  createBoost,
  promoteBoostToAspect,
} from "./entities/aspects";

export {
  DEFAULT_REFRESH,
  MIN_REFRESH,
  type SpendReason,
  type FatePointPool,
  type GmFatePool,
  type FatePointError,
  type FatePointEvent,
  type Transition,
  type CreateFatePointPoolInput,
  type ConcedeGmConflictInput,
  createFatePointPool,
  spendFatePoint,
  acceptCompel,
  refuseCompel,
  recordHostileInvoke,
  concedeConflict,
  endConflictFatePoints,
  endScene,
  startSession,
  startScenario,
  setRefresh,
  createGmFatePool,
  spendGmFatePoint,
  recordGmCarryOver,
  concedeGmConflict,
  startGmScene,
} from "./entities/fate-points";

export {
  DEFAULT_PYRAMID,
  type ActionType,
  type SkillId,
  type SkillStressBonus,
  type SkillDefinition,
  type SkillCatalog,
  type SkillRatings,
  type SkillPyramid,
  type SkillError,
  type ValidateSkillColumnsOptions,
  getSkillRating,
  canUseSkillForAction,
  validateSkillPyramid,
  validateSkillColumns,
} from "./entities/skills";

export {
  DEFAULT_FREE_STUNTS,
  type StuntId,
  type StuntEffect,
  type Stunt,
  type StuntError,
  type AddStuntOptions,
  createStunt,
  calculateStuntRefreshCost,
  computeEffectiveRefresh,
  addStunt,
  removeStunt,
} from "./entities/stunts";

export {
  type StressBox,
  type StressTrack,
  type StressError,
  deriveStressBoxCount,
  createStressTrack,
  findLowestAvailableBox,
  getHighestAvailableBox,
  markStressBox,
  clearStressTrack,
} from "./entities/stress";

export {
  CONSEQUENCE_VALUES,
  CONSEQUENCE_RECOVERY_DIFFICULTY,
  type ConsequenceSeverity,
  type ConsequenceState,
  type ConsequenceSlot,
  type ConsequenceError,
  type CreateDefaultConsequenceSlotsInput,
  type TakeConsequenceInput,
  type ChosenConsequence,
  type AbsorbHitInput,
  type AbsorbHitResult,
  createDefaultConsequenceSlots,
  takeConsequence,
  startConsequenceRecovery,
  clearConsequence,
  getRecoveryDifficulty,
  absorbHit,
  canAbsorbHit,
} from "./entities/consequences";

export {
  type EntityKind,
  type FateEntity,
  type FateEntityError,
  type CreateFateEntityInput,
  type CreateCharacterInput,
  type AbsorbEntityHitInput,
  type AbsorbEntityHitResult,
  createFateEntity,
  createCharacter,
  getEntityAspects,
  addEntityAspect,
  removeEntityAspect,
  addEntityBoost,
  consumeEntityBoost,
  absorbEntityHit,
  canEntityAbsorbHit,
  clearEntityStress,
} from "./entities/entity";

export {
  type Outcome,
  classifyOutcome,
} from "./resolution/outcomes";

export {
  type Opposition,
  type ActionRollInput,
  computeRollTotal,
  computeOppositionTotal,
} from "./resolution/actions";

export {
  type ResolutionError,
  type ResolutionSummary,
  type ResolveActionOptions,
  type OvercomeInput,
  type OvercomeResolution,
  type CreateAdvantageInput,
  type CreateAdvantageResolution,
  type AttackInput,
  type AttackResolution,
  type DefendInput,
  type DefendResolution,
  resolveOvercome,
  resolveCreateAdvantage,
  resolveAttack,
  resolveDefend,
} from "./resolution/resolve";

export {
  type TeamworkError,
  type CombinedSkillsResult,
  combineSkills,
} from "./resolution/teamwork";

export {
  INVOKE_BONUS,
  type InvokeChoice,
  type InvokeError,
  type ResolvedSkillForAction,
  type ApplyInvokesInput,
  type ApplyInvokesResult,
  type ResolveWithEntityInput,
  type ResolveWithEntityOutput,
  resolveSkillForAction,
  getStuntBonus,
  applyInvokes,
  resolveWithEntity,
} from "./resolution/invokes";

export {
  type ZoneId,
  type SceneId,
  type ZoneConnection,
  type Zone,
  type Scene,
  type SceneError,
  type CreateSceneInput,
  type ConnectZonesInput,
  type MoveEntityOptions,
  createScene,
  createZone,
  addZone,
  connectZones,
  placeEntityInZone,
  canMoveFreely,
  moveEntity,
} from "./play/scene";

export {
  type ConflictType,
  type ConflictState,
  type ConflictError,
  computeTurnOrder,
  createConflict,
  getCurrentActorId,
  advanceTurn,
  concedePcInConflict,
  concedeNpcInConflict,
  markTakenOut,
  endConflict,
} from "./play/conflict";

export {
  DEFAULT_CONTEST_TARGET_VICTORIES,
  type ContestState,
  type ContestRollEntry,
  type ContestError,
  type ContestExchangeOutcome,
  createContest,
  resolveContestExchange,
} from "./play/contest";

export {
  type ChallengeGoalState,
  type ChallengeGoal,
  type ChallengeState,
  type ChallengeError,
  createChallenge,
  resolveChallengeGoal,
  isChallengeComplete,
} from "./play/challenge";

export {
  type MilestoneKind,
  type AdvancementError,
  type AdvanceSkillOptions,
  swapSkillRanks,
  renameEntityAspect,
  swapStunt,
  purchaseStuntOnMilestone,
  advanceSkillByOne,
  gainMajorMilestoneRefresh,
} from "./play/advancement";

export {
  type ActivePlayMode,
  type SessionState,
  type SessionError,
  type CreateSessionInput,
  type SessionTransition,
  createSession,
  beginScene,
  finishScene,
  advanceToNextSession,
  startNewScenario,
  getSessionEntity,
  updateSessionEntity,
  setActivePlay,
  serializeSession,
  deserializeSession,
} from "./play/session";

export {
  type GameToneNotes,
  type GameSetting,
  type GameScaleLevel,
  type GameScale,
  type GameIssueKind,
  type GameIssue,
  type GameLocation,
  type GameCreationState,
  type GameCreationError,
  type CreateGameSetupInput,
  type SetGameSettingInput,
  type SetGameScaleInput,
  type AddGameIssueInput,
  type AddImportantLocationInput,
  type AddPlayerCharacterOptions,
  type GameCreationStatus,
  createGameSetup,
  setGameSetting,
  setGameScale,
  addGameIssue,
  removeGameIssue,
  addImportantNpc,
  addImportantLocation,
  setGameSkillCatalog,
  addSettingStunt,
  addPlayerCharacter,
  getGameCreationStatus,
  finalizeGameCreation,
} from "./play/game-creation";

export {
  STANDARD_PYRAMID,
  DEFAULT_SKILLS,
  DEFAULT_SKILL_CATALOG,
} from "./presets/fate-core";

export {
  type NamelessNpcTier,
  type NpcPresetError,
  type CreateNamelessNpcInput,
  type CreateSupportingNpcInput,
  type CreateMainNpcInput,
  type NamelessMob,
  type CreateNamelessMobInput,
  type ApplyMobHitResult,
  createNamelessNpc,
  createSupportingNpc,
  createMainNpc,
  createNamelessMob,
  getMobSkillRating,
  applyMobHit,
  splitMob,
} from "./presets/npcs";

export {
  type WeaponArmorError,
  type WeaponArmorOptions,
  applyWeaponAndArmor,
  resolveAttackWithWeaponAndArmor,
} from "./extras/weapon-armor";
