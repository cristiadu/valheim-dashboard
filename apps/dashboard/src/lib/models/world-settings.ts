/** A world preset. Setting one overwrites modifiers that came before it on the launch line. */
export type PresetName = 'normal' | 'casual' | 'easy' | 'hard' | 'hardcore' | 'immersive' | 'hammer';

/** How hard fights are. Omitted means the preset's or the world's own combat. */
export type CombatValue = 'veryeasy' | 'easy' | 'hard' | 'veryhard';

/** What a player loses on death. Omitted means the preset's or the world's own penalty. */
export type DeathPenaltyValue = 'casual' | 'veryeasy' | 'easy' | 'hard' | 'hardcore';

/** How much the world drops. Omitted means the preset's or the world's own rate. */
export type ResourcesValue = 'muchless' | 'less' | 'more' | 'muchmore' | 'most';

/** How often raids come. Omitted means the preset's or the world's own rate. `none` turns raids off. */
export type RaidsValue = 'none' | 'muchless' | 'less' | 'more' | 'muchmore';

/** What may go through portals. Omitted means the preset's or the world's own rule. */
export type PortalsValue = 'casual' | 'hard' | 'veryhard';

/**
 * World options the dedicated server reads from its launch line. A null slider means that `-modifier` is left off,
 * and a false key means that `-setkey` is left off. The server has no day-only option.
 */
export type WorldSettings = {
  preset: PresetName | null;
  combat: CombatValue | null;
  deathpenalty: DeathPenaltyValue | null;
  resources: ResourcesValue | null;
  raids: RaidsValue | null;
  portals: PortalsValue | null;
  nobuildcost: boolean;
  playerevents: boolean;
  passivemobs: boolean;
  nomap: boolean;
};

/** One choice in a slider, with the word the launch line uses and the words the page shows. */
export type SettingOption<T extends string> = { value: T; label: string };

/** Presets the dedicated server accepts, in the guide's order. */
export const PRESET_OPTIONS: SettingOption<PresetName>[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'casual', label: 'Casual' },
  { value: 'easy', label: 'Easy' },
  { value: 'hard', label: 'Hard' },
  { value: 'hardcore', label: 'Hardcore' },
  { value: 'immersive', label: 'Immersive' },
  { value: 'hammer', label: 'Hammer' },
];

/** Combat values. */
export const COMBAT_OPTIONS: SettingOption<CombatValue>[] = [
  { value: 'veryeasy', label: 'Very easy' },
  { value: 'easy', label: 'Easy' },
  { value: 'hard', label: 'Hard' },
  { value: 'veryhard', label: 'Very hard' },
];

/** Death penalty values. */
export const DEATH_PENALTY_OPTIONS: SettingOption<DeathPenaltyValue>[] = [
  { value: 'casual', label: 'Casual' },
  { value: 'veryeasy', label: 'Very easy' },
  { value: 'easy', label: 'Easy' },
  { value: 'hard', label: 'Hard' },
  { value: 'hardcore', label: 'Hardcore' },
];

/** Resource rate values. */
export const RESOURCES_OPTIONS: SettingOption<ResourcesValue>[] = [
  { value: 'muchless', label: 'Much less' },
  { value: 'less', label: 'Less' },
  { value: 'more', label: 'More' },
  { value: 'muchmore', label: 'Much more' },
  { value: 'most', label: 'Most' },
];

/** Raid rate values. `none` is how raids are turned off. */
export const RAIDS_OPTIONS: SettingOption<RaidsValue>[] = [
  { value: 'none', label: 'None' },
  { value: 'muchless', label: 'Much less' },
  { value: 'less', label: 'Less' },
  { value: 'more', label: 'More' },
  { value: 'muchmore', label: 'Much more' },
];

/** Portal values. */
export const PORTALS_OPTIONS: SettingOption<PortalsValue>[] = [
  { value: 'casual', label: 'Casual: metals can go through' },
  { value: 'hard', label: 'Hard: no leaving a boss fight' },
  { value: 'veryhard', label: 'Very hard: no portals' },
];

/** Checkbox keys, with what each one does. */
export const SETKEY_OPTIONS: { key: 'nobuildcost' | 'playerevents' | 'passivemobs' | 'nomap'; label: string; detail: string }[] = [
  { key: 'nobuildcost', label: 'No build cost', detail: 'Building takes no materials. Recipes still have to be found.' },
  { key: 'playerevents', label: 'Player-based raids', detail: "Raids follow each player's own progress, not the world's." },
  { key: 'passivemobs', label: 'Passive enemies', detail: 'Enemies attack only after they are hit.' },
  { key: 'nomap', label: 'No map', detail: 'Nobody gets a map or a minimap.' },
];

/** What saving world settings did to the running server. */
export type SettingsOutcome = 'saved' | 'restarted' | 'waiting';

/**
 * Returns what to do after the start file is saved. A stopped server stays stopped. A running server restarts only
 * when nobody is online, and otherwise waits.
 */
export const restartPlan = (running: boolean, online: number): 'save' | 'restart' | 'wait' => {
  if (!running) {
    return 'save';
  }
  return online === 0 ? 'restart' : 'wait';
};

/** The world settings panel: the launch line's options, whether this visitor may change them, and how a save applied. */
export type WorldSettingsView = {
  settings: WorldSettings;
  canEdit: boolean;
  /** True when `valheim_server` is running. */
  running: boolean;
  /** Players with a session the log has not ended. */
  online: number;
  /** True when a restart is waiting because someone is online. */
  waiting: boolean;
  outcome: SettingsOutcome | null;
};

/** Slider names, in the order they are written after the preset. */
const MODIFIERS = ['combat', 'deathpenalty', 'resources', 'raids', 'portals'] as const;

/** Returns [value] when it is null or one of [allowed], and undefined when it is anything else. */
const choiceOf = <T extends string>(value: unknown, allowed: readonly T[]): T | null | undefined => {
  if (value === null) {
    return null;
  }
  return typeof value === 'string' && allowed.includes(value as T) ? (value as T) : undefined;
};

/** Returns the world settings in [value], or null when a field is missing or not one of the server's values. */
export const worldSettingsOf = (value: unknown): WorldSettings | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const preset = choiceOf(record.preset, PRESET_OPTIONS.map((option) => option.value));
  const combat = choiceOf(record.combat, COMBAT_OPTIONS.map((option) => option.value));
  const deathpenalty = choiceOf(record.deathpenalty, DEATH_PENALTY_OPTIONS.map((option) => option.value));
  const resources = choiceOf(record.resources, RESOURCES_OPTIONS.map((option) => option.value));
  const raids = choiceOf(record.raids, RAIDS_OPTIONS.map((option) => option.value));
  const portals = choiceOf(record.portals, PORTALS_OPTIONS.map((option) => option.value));
  if ([preset, combat, deathpenalty, resources, raids, portals].includes(undefined)) {
    return null;
  }
  const keys = SETKEY_OPTIONS.map((option) => option.key);
  if (keys.some((key) => typeof record[key] !== 'boolean')) {
    return null;
  }
  return {
    preset: preset ?? null,
    combat: combat ?? null,
    deathpenalty: deathpenalty ?? null,
    resources: resources ?? null,
    raids: raids ?? null,
    portals: portals ?? null,
    nobuildcost: record.nobuildcost === true,
    playerevents: record.playerevents === true,
    passivemobs: record.passivemobs === true,
    nomap: record.nomap === true,
  };
};

/**
 * Returns the launch arguments for [settings]. The preset comes first, because it overwrites modifiers written
 * before it, and each modifier and key follows.
 */
export const worldSettingArguments = (settings: WorldSettings): string[] => {
  const args: string[] = [];
  if (settings.preset !== null) {
    args.push('-preset', settings.preset);
  }
  for (const name of MODIFIERS) {
    const value = settings[name];
    if (value !== null) {
      args.push('-modifier', name, value);
    }
  }
  for (const { key } of SETKEY_OPTIONS) {
    if (settings[key]) {
      args.push('-setkey', key);
    }
  }
  return args;
};
