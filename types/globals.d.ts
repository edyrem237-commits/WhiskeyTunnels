// Types for the globals that js/boot.js and js/data.js put on window, so TypeScript can check the plain JS files
// (npm run types). No build step: this file is only read by the type checker.

/** The shape of data/defaults.json. Property typos in the game's data access become type errors. */
type WTData = typeof import('../data/defaults.json');

interface WTMap {
  name: string;
  kind: 'waves' | 'dungeon' | 'devtest' | string;
  rows: string[];
  /** devtest only: random seed, seconds between waves, zombies per scripted wave (the last one repeats) */
  seed?: number;
  intermission?: number;
  waves?: number[];
}
interface WTProblem {
  level: 'error' | 'warn';
  path: string;
  msg: string;
}

declare var WT_BUILD: string;
declare var WT_V: string;
declare var WT_DEFAULTS: WTData;
declare var WT_SCHEMA: any;
declare var WT_LEGEND: Record<string, string>;
declare var WT_MAPS_DEFAULT: Record<string, WTMap>;
declare var WT_ANIMS_SAVED: Record<string, any>;
/** data/sounds.json */
declare var WT_SOUNDS_DEFAULT: { mix: Record<string, number>; sounds: Record<string, WTSound> };
/** data/skills.json */
interface WTSkillNode {
  id: number;
  x: number;
  y: number;
  name: string;
  level: number;
  entry: string;
}
interface WTSkillBoard {
  nodes: WTSkillNode[];
  links: { from: number; to: number }[];
  nextId?: number;
}
interface WTSkillClassDraft {
  className: string;
  tree: WTSkillBoard;
  skills: WTSkillBoard;
  notes: { levels: Record<string, string>; floors: Record<string, string> };
}
declare var WT_SKILLS_DEFAULT: {
  format: string;
  coordinates: string;
  links: string;
  floorZero: string;
  classes: Record<string, WTSkillClassDraft>;
};
interface WTSound {
  label: string;
  cat: string;
  bus: 'sfx' | 'ui' | 'ambience' | string;
  files: string[];
  volume: number;
  pitchVar: number;
  volVar: number;
  maxVoices: number;
  cooldown: number;
  priority: number;
  loop: boolean;
  positional: boolean;
  synth: any;
}
declare var WT_KEY: string;
declare var WT_MAPS_KEY: string;
declare var WT_ANIMS_KEY: string;

interface Window {
  __game: any;
}
interface Performance {
  /** Chrome only */
  memory?: { usedJSHeapSize: number };
}
