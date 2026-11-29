import type { WorldSettings, WorldSettingsView } from '#/lib/models/world-settings';

/** Address of the server's world settings. */
const SETTINGS_URL = '/api/world-settings';

/** Text shown when the dashboard can't be reached. */
const NO_ANSWER_TEXT = 'The dashboard did not answer.';

/**
 * The world settings as the Server tab shares them: what the start file says, what went wrong the last time, and
 * whether a save is on its way. The view stays null until the first load.
 */
export const worldSettings = $state<{ view: WorldSettingsView | null; problem: string; isBusy: boolean }>({
  view: null,
  problem: '',
  isBusy: false,
});

/** Reads the world settings from the dashboard. */
export const loadWorldSettings = async (): Promise<void> => {
  try {
    const response = await fetch(SETTINGS_URL);
    if (response.ok) {
      worldSettings.view = (await response.json()) as WorldSettingsView;
      worldSettings.problem = '';
    } else {
      worldSettings.problem = await response.text();
    }
  } catch {
    worldSettings.problem = NO_ANSWER_TEXT;
  }
};

/** Saves [settings] and shows how the server will pick them up. */
export const saveWorldSettings = async (settings: WorldSettings): Promise<void> => {
  worldSettings.isBusy = true;
  worldSettings.problem = '';
  try {
    const response = await fetch(SETTINGS_URL, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (response.ok) {
      worldSettings.view = (await response.json()) as WorldSettingsView;
    } else {
      worldSettings.problem = await response.text();
    }
  } catch {
    worldSettings.problem = NO_ANSWER_TEXT;
  } finally {
    worldSettings.isBusy = false;
  }
};
