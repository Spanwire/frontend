import type { DateFormat } from "next-app-kit/display";

/**
 * How Spanwire writes dates, given to next-app-kit's `stamp` and `<DisplaySettings>`: the kit's lengths with a 24-hour clock, "Dec 3, 19:14"
 * in tables ("short"), "Dec 3, 2026, 19:14" in the inspector ("long"), "19:14" ("clock") and "19:14:05" in the live log ("tick").
 */
export const FORMAT: DateFormat = { hourCycle: "h23" };

/** The calendar day of an instant in a time zone, as 2026-12-10. */
export const dateKey = (at: string | Date, timeZone: string): string => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(at));

/** The day of an instant in words, as a heading has it: December 10, 2026. */
export const longDay = (at: string, lang: string, timeZone: string): string =>
  new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone }).format(new Date(at));
