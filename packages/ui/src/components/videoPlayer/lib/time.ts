const MAX_SAFE_SECONDS = 8.64e12;

const SECONDS_PER_WEEK = 604800;
const SECONDS_PER_DAY = 86400;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;

export function durationDateTime(durationSeconds: number) {
  if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
    return "PT0S";
  }

  const total = Math.floor(Math.min(durationSeconds, MAX_SAFE_SECONDS));
  const weeks = Math.floor(total / SECONDS_PER_WEEK);
  const days = Math.floor((total % SECONDS_PER_WEEK) / SECONDS_PER_DAY);
  const hours = Math.floor((total % SECONDS_PER_DAY) / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = total % SECONDS_PER_MINUTE;

  const dateParts = [weeks > 0 ? `${weeks}W` : "", days > 0 ? `${days}D` : ""];
  const timeParts = [
    hours > 0 ? `${hours}H` : "",
    minutes > 0 ? `${minutes}M` : "",
    seconds > 0 ? `${seconds}S` : "",
  ];

  const datePart = dateParts.join("");
  const timePart = timeParts.join("");

  if (!datePart && !timePart) {
    return "PT0S";
  }

  return timePart ? "P" + datePart + "T" + timePart : "P" + datePart;
}

export function formatClock(seconds: number, showHours = false): string {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_SAFE_SECONDS) {
    return showHours ? "00:00:00" : "00:00";
  }

  const totalSeconds = Math.floor(seconds);
  const HH = Math.floor(totalSeconds / 3600)
    .toString()
    .padStart(2, "0");
  const MM = Math.floor((totalSeconds % 3600) / 60)
    .toString()
    .padStart(2, "0");
  const SS = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, "0");

  return showHours ? `${HH}:${MM}:${SS}` : `${MM}:${SS}`;
}
