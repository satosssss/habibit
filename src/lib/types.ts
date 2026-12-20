export type HabitType = 'boolean' | 'quantity' | 'timer';
export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'] as const;

export interface Habit {
  id: string;
  name: string;
  icon: string;           // key into ICONS (src/lib/icons.ts)
  color: string;          // hex, row fill
  category: string;       // time/context: Morning, Health, Evening
  intention: string;      // meaning/purpose: Study, Do Hard Things, …
  type: HabitType;
  target: number;         // quantity: units to reach | timer: seconds
  unit: string;           // 'cups' | 'calories' | 'minutes' … (empty for boolean/timer)
  frequency: number[];    // weekday indices, 0 = Sunday
  order: number;          // sort within a category
  createdAt: number;
  difficulty?: Difficulty; // stored preference (add-habit design: form materialises 'medium')
  reminderTime?: string;   // 'HH:MM' local; empty/absent = no preferred reminder
  /** Archived periods, date keys, half-open [from, to). An open last pause means archived. See lib/archive.ts. */
  pauses?: Pause[];
  modifiedAt?: number;     // epoch ms of the last local change; stamped by the db hooks (see db.ts)
}

export interface Pause {
  from: string;            // 'YYYY-MM-DD', the first paused day
  to?: string;             // 'YYYY-MM-DD', the first day active again; absent = still archived
}

export interface Entry {
  id: string;      // `${habitId}_${date}` — one row per habit/day by construction
  habitId: string;
  date: string;    // 'YYYY-MM-DD', local
  value: number;   // boolean 0|1, quantity count, timer seconds done
  timestamp: number;
  modifiedAt?: number;     // stamped by the db hooks; the seed marker never carries one
}

export type ChallengeType = 'streak7' | 'weekend' | 'category7';
export type ChallengeStatus = 'active' | 'won' | 'failed' | 'abandoned';

export interface Challenge {
  id: string;
  type: ChallengeType;
  habitId?: string;        // streak7 scope
  category?: string;       // category7 scope
  scopeLabel: string;      // human-readable scope, shown in UI
  status: ChallengeStatus;
  startedAt: number;       // epoch ms (join time)
  resultAt?: number;       // epoch ms when won/failed/abandoned
  modifiedAt?: number;     // stamped by the db hooks
}

/** Badges spec R3: one row per earned badge, keyed by catalog id. */
export interface EarnedBadge {
  id: string;              // catalog id from src/lib/badges.ts
  earnedAt: number;        // epoch ms, first time the threshold was met
  modifiedAt?: number;     // stamped by the db hooks
}

export type ActivityLevel = 'low' | 'moderate' | 'high';
export type CoachingTone = 'gentle' | 'direct';

/** Profile spec R2: the onboarding answers, one row, id 'me'. */
export interface ProfileLifestyle {
  wakeTime: string;        // 'HH:MM'
  sleepTime: string;       // 'HH:MM'
  schedule: string;        // free text: work/school shape
  activityLevel: ActivityLevel;
  currentHabits: string;
  timeSinks: string;
}

export interface ProfileGoals {
  items: string[];         // 1-3 entries, trimmed; empty strings dropped on save
  timeframe: string;
  why: string;
}

export interface ProfilePreferences {
  reminderTime: string;    // 'HH:MM' or ''
  tone: CoachingTone;
}

/** One AI suggestion; `id` is stable for the cache lifetime only. */
export interface HabitSuggestion {
  id: string;
  name: string;
  reason: string;
  suggestedTime: string;   // 'HH:MM' or ''
  firstStep: string;
}

export interface RecommendationCache {
  generatedAt: number;
  dataThrough: string;     // last entry date the model saw ('YYYY-MM-DD')
  source: 'server' | 'on-device';
  suggestions: HabitSuggestion[];
}

/** Onboarding v2: how the app addresses you. Cosmetic only, never sent to AI. */
export interface ProfileIdentity {
  displayName: string;     // trimmed; '' means "not set"
  avatarId: string;        // key into AVATARS (src/lib/avatars.ts)
}

export interface Profile {
  id: 'me';
  accountEmail: string | null;
  identity: ProfileIdentity;
  lifestyle: ProfileLifestyle;
  goals: ProfileGoals;
  challenges: string;
  preferences: ProfilePreferences;
  skipped: boolean;
  onboardedAt: number;
  updatedAt: number;       // when the ANSWERS last changed (not touched by the suggestion cache)
  recommendations: RecommendationCache | null;
  modifiedAt?: number;     // any change to the row at all; stamped by the db hooks
}

/** The kinds of record that can be synced; also the prefix of a tombstone key. */
export type SyncKind = 'habit' | 'entry' | 'challenge' | 'badge' | 'profile';

/**
 * A deletion made on this device. Dexie hard-deletes rows, so without this a
 * later sync could not tell "deleted here" from "never had it". Keyed by
 * `${kind}:${rowId}`, so it is bounded by the number of distinct records.
 */
export interface Tombstone {
  key: string;
  kind: SyncKind;
  rowId: string;
  deletedAt: number;       // epoch ms
}
