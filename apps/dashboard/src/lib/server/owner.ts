import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { type OwnerSettings, OWNER_FILE_NAME, OWNER_LINE_PATTERN } from '#/lib/server/models';

/** Settings for when the owner file is missing or has no such line: nothing is set, so no one can change anything. */
const NOTHING_SET: OwnerSettings = { password: null, ip: null };

/**
 * Reads the owner settings from [text], the owner file's lines. A blank value counts as not set, and other lines are
 * skipped.
 */
export const ownerSettingsOf = (text: string): OwnerSettings => {
  const settings: OwnerSettings = { ...NOTHING_SET };
  for (const line of text.split(/\r?\n/)) {
    const match = OWNER_LINE_PATTERN.exec(line);
    if (match?.groups && match.groups.value !== '') {
      if (match.groups.key === 'password') {
        settings.password = match.groups.value!;
      } else {
        settings.ip = match.groups.value!;
      }
    }
  }
  return settings;
};

/**
 * Reads the owner file next to the server's log at [logFile]. Nothing is set when the file is missing, so the owner
 * can't change anything until it is there.
 */
export const readOwnerSettings = (logFile: string): OwnerSettings => {
  try {
    return ownerSettingsOf(readFileSync(join(dirname(logFile), OWNER_FILE_NAME), 'utf8'));
  } catch {
    return { ...NOTHING_SET };
  }
};
