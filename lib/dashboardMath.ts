import { attendanceDay, attendanceTimezone } from "@/lib/attendance";

export function dashboardDateOffset(day: string, days: number) {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}
function calendarFormatter(timezone: string) {
    return new Intl.DateTimeFormat("en-GB", { timeZone: attendanceTimezone(timezone), era: "short",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
        second: "2-digit", hourCycle: "h23" });
}

/** Store local clock fields on the UTC calendar for date arithmetic. */
function localClock(instant: number, formatter: Intl.DateTimeFormat) {
    const values = formatter.formatToParts(instant);
    const field = (type: Intl.DateTimeFormatPartTypes) => values.find(part => part.type === type)!.value;
    const year = Number(field("year"));
    const clock = new Date(0);
    // Intl's 1 BC is ISO year 0. setUTCFullYear also preserves years 1–99.
    clock.setUTCFullYear(field("era") === "BC" ? 1 - year : year, Number(field("month")) - 1, Number(field("day")));
    clock.setUTCHours(Number(field("hour")), Number(field("minute")), Number(field("second")), 0);
    return clock;
}

function resolveMidnight(target: number, formatter: Intl.DateTimeFormat) {
    let instant = target;
    let previous: number | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
        const next = instant + target - localClock(instant, formatter).getTime();
        if (next === instant) break;
        // A skipped local midnight can alternate between the two UTC offsets.
        if (next === previous) return new Date(Math.max(instant, next));
        previous = instant;
        instant = next;
    }
    return new Date(instant);
}

/** Return the half-open billing month containing this instant in the branch timezone. */
export function paymentMonthBounds(instant: Date, timezone: string) {
    const formatter = calendarFormatter(timezone);
    const first = localClock(instant.getTime(), formatter);
    first.setUTCDate(1);
    first.setUTCHours(0, 0, 0, 0);
    const start = resolveMidnight(first.getTime(), formatter);
    first.setUTCMonth(first.getUTCMonth() + 1);
    return { start, end: resolveMidnight(first.getTime(), formatter) };
}

/** Resolve a local calendar boundary without relying on the server timezone. */
export function dashboardDayStart(day: string, timezone: string) {
    return resolveMidnight(Date.parse(`${day}T00:00:00Z`), calendarFormatter(timezone));
}
export function dashboardLocalTime(now: Date, timezone: string) {
    return new Intl.DateTimeFormat("en-GB", { timeZone: attendanceTimezone(timezone), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}
export function dashboardMonth(month: string, timezone: string) {
    const first = `${month}-01`;
    const date = new Date(`${first}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const next = date.toISOString().slice(0, 10);
    const days: string[] = [];
    for (let day = first; day < next; day = dashboardDateOffset(day, 1)) days.push(day);
    return { first, next, days, start: dashboardDayStart(first, timezone), end: dashboardDayStart(next, timezone) };
}
export function dashboardToday(now: Date, timezone: string) { return attendanceDay(now, timezone); }
export function dashboardRate(collected: number, billed: number, waived: number) {
    return billed > waived ? Math.round(collected / (billed - waived) * 100) : null;
}
