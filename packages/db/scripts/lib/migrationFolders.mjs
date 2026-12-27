/** `YYYYMMDDHHMMSS_name` folder prefix → the epoch millis drizzle records. */
const FOLDER_PREFIX = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:_|$)/u;

/** Reject impossible dates: NaN would corrupt the numeric `created_at` ledger.
 * @param {string} folderName @returns {number} */
export function folderMillis(folderName) {
  const match = FOLDER_PREFIX.exec(folderName);
  if (!match) {
    throw new Error(`Invalid migration folder name: ${folderName}`);
  }

  const [year, month, day, hour, minute, second] = match
    .slice(1, 7)
    .map(Number);
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined ||
    second === undefined
  ) {
    throw new Error(`Invalid migration folder name: ${folderName}`);
  }
  const millis = Date.UTC(year, month - 1, day, hour, minute, second);
  const parsed = new Date(millis);

  const exact =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day &&
    parsed.getUTCHours() === hour &&
    parsed.getUTCMinutes() === minute &&
    parsed.getUTCSeconds() === second;
  if (!exact) {
    throw new Error(`Invalid migration folder timestamp: ${folderName}`);
  }

  return millis;
}
