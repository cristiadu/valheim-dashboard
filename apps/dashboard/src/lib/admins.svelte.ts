import type { AdminsView } from '#/lib/models/admins';

/** Address of the server's admin list. */
const ADMINS_URL = '/api/admins';

/** Text shown when the dashboard can't be reached. */
const NO_ANSWER_TEXT = 'The dashboard did not answer.';

/**
 * The admin list as the pages share it: who is an admin and who can be made one, what went wrong the last time, and
 * whether a change is on its way. The view stays null until the first load.
 */
export const admins = $state<{ view: AdminsView | null; problem: string; isBusy: boolean }>({ view: null, problem: '', isBusy: false });

/** Reads the admin list from the dashboard. */
export const loadAdmins = async (): Promise<void> => {
  try {
    const response = await fetch(ADMINS_URL);
    if (response.ok) {
      admins.view = (await response.json()) as AdminsView;
      admins.problem = '';
    } else {
      admins.problem = await response.text();
    }
  } catch {
    admins.problem = NO_ANSWER_TEXT;
  }
};

/** Makes [steamId] an admin with `POST`, or takes them off the list with `DELETE`, then shows the list as it is after. */
export const changeAdmin = async (method: 'POST' | 'DELETE', steamId: string): Promise<void> => {
  admins.isBusy = true;
  admins.problem = '';
  try {
    const response = await fetch(ADMINS_URL, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ steamId }),
    });
    if (response.ok) {
      admins.view = (await response.json()) as AdminsView;
    } else {
      admins.problem = await response.text();
    }
  } catch {
    admins.problem = NO_ANSWER_TEXT;
  } finally {
    admins.isBusy = false;
  }
};

/** True when [steamId] is in the admin list. */
export const isAdmin = (steamId: string): boolean => admins.view?.admins.some((admin) => admin.steamId === steamId) ?? false;

/** True when [steamId] is a player the server has seen who is not an admin yet. */
export const canBeAdmin = (steamId: string): boolean => admins.view?.candidates.some((player) => player.steamId === steamId) ?? false;
