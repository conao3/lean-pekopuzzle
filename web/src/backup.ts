import type { ColorTheme } from "./generator.ts";
import type { Lang } from "./i18n.ts";
import { parseProgress, type PlayerProgress } from "./progress.ts";

export const BACKUP_FILE_NAME = "pekopuzzle-backup.json";
export const MAX_BACKUP_BYTES = 64 * 1024;

export interface BackupSettings {
  currentLang: Lang;
  colorTheme: ColorTheme;
  patternMode: boolean;
  autoExcludeOnPlace: boolean;
  autoPlaceOnBasic: boolean;
  hintLimit: number;
}

export interface Backup {
  progress: PlayerProgress;
  settings: BackupSettings;
}

const isBoolean = (value: unknown) => typeof value === "boolean";

const SETTING_CHECKS: Record<keyof BackupSettings, (value: unknown) => boolean> = {
  currentLang: (value) => value === "ja" || value === "en",
  colorTheme: (value) => value === "pastel" || value === "cud",
  patternMode: isBoolean,
  autoExcludeOnPlace: isBoolean,
  autoPlaceOnBasic: isBoolean,
  hintLimit: (value) => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5,
};

function requireRecord(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Unrecognized backup file");
  }
  const actual = Object.keys(value);
  if (actual.length !== keys.length || !keys.every((key) => Object.hasOwn(value, key))) {
    throw new Error("Unrecognized backup file");
  }
  return value as Record<string, unknown>;
}

export function encodeBackup(
  stored: Record<string, string | null> | null,
  currentProgress: PlayerProgress,
  currentSettings: BackupSettings,
): string {
  return JSON.stringify({ stored, currentProgress, currentSettings }, null, 2);
}

// Accept only a file with the exact shape written by `encodeBackup`; throw on anything else.
// `stored` holds raw storage values for manual recovery, so only its types are checked.
export function parseBackup(text: string, storedKeys: readonly string[]): Backup {
  const root = requireRecord(JSON.parse(text), ["stored", "currentProgress", "currentSettings"]);
  if (root.stored !== null) {
    const stored = requireRecord(root.stored, storedKeys);
    if (!Object.values(stored).every((value) => value === null || typeof value === "string")) {
      throw new Error("Unrecognized backup file");
    }
  }
  const settings = requireRecord(root.currentSettings, Object.keys(SETTING_CHECKS));
  for (const [key, isValid] of Object.entries(SETTING_CHECKS)) {
    if (!isValid(settings[key])) throw new Error(`Unrecognized backup setting: ${key}`);
  }
  return {
    progress: parseProgress(root.currentProgress),
    settings: settings as unknown as BackupSettings,
  };
}
