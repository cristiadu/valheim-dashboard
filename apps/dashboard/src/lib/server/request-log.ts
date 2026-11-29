import {
  MAX_LOGGED_ADDRESS_LENGTH,
  OWNER_LOGGED_PATHS,
  type OwnerVerdict,
  UNLOGGED_PATH_PREFIXES,
} from '#/lib/server/models';

/** What the log line of one answered request says. */
export type RequestLogEntry = {
  /** When the request was answered. */
  at: Date;
  method: string;
  pathname: string;
  /** The query part of the address, with its `?`, or an empty text. */
  search: string;
  /** The status the dashboard answered with. */
  status: number;
  durationMs: number;
  /** The `X-Forwarded-For` header as it arrived, or null when the request had none, as on this PC. */
  forwardedFor: string | null;
  /** Whether the request counted as the owner's, see `ownerVerdict`. */
  verdict: OwnerVerdict;
};

/** Pads a date part to two digits. */
const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** Writes [at] in the server's local time as `2026-11-29 11:17:00`, like the other lines in the dashboard's log. */
const stampOf = (at: Date): string =>
  `${at.getFullYear()}-${twoDigits(at.getMonth() + 1)}-${twoDigits(at.getDate())} ` +
  `${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}:${twoDigits(at.getSeconds())}`;

/** Keeps printable characters only and cuts [text] short, since a visitor can send any text in a header. */
const safeAddress = (text: string): string => text.replace(/[^\x20-\x7e]/g, '?').slice(0, MAX_LOGGED_ADDRESS_LENGTH);

/**
 * Returns the log line for [entry], for example `2026-11-29 11:17:00 GET /api/admins 200 3ms from=198.51.100.4 owner=wrong-ip`,
 * or null for the files and streams the browser fetches by the dozen. Only the pages that care say `owner=`.
 * Cookies, passwords and request bodies are never written.
 */
export const requestLogLine = (entry: RequestLogEntry): string | null => {
  if (UNLOGGED_PATH_PREFIXES.some((prefix) => entry.pathname.startsWith(prefix))) {
    return null;
  }
  const from = entry.forwardedFor === null ? 'this PC' : safeAddress(entry.forwardedFor);
  const owner = OWNER_LOGGED_PATHS.includes(entry.pathname) ? ` owner=${entry.verdict}` : '';
  return `${stampOf(entry.at)} ${entry.method} ${entry.pathname}${entry.search} ${entry.status} ${entry.durationMs}ms from=${from}${owner}`;
};

/** Writes the log line for [entry] to the dashboard's output, which the Dashboard window saves in `dashboard.log`. */
export const logRequest = (entry: RequestLogEntry): void => {
  const line = requestLogLine(entry);
  if (line !== null) {
    process.stdout.write(`${line}\n`);
  }
};
