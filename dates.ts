// How a post's day reads.
import type { textsIn } from "./messages.ts";

/** `date` as `day` writes it when it starts with `YYYY-MM-DD`, else as it is. */
export function dateText(date: string, day: ReturnType<typeof textsIn>["date"]): string {
	const found = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(date);
	return found === null ? date : day(Number(found[1]), Number(found[2]), Number(found[3]));
}

/** The day it is at `time` where this runs, `YYYY-MM-DD`: on the server, the Pi's own day. */
export function dayAt(time: number): string {
	const date = new Date(time);
	const two = (part: number) => String(part).padStart(2, "0");
	return `${String(date.getFullYear()).padStart(4, "0")}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The day `text` starts with, `YYYY-MM-DD`; `""` when it is no day of the calendar. */
export function dayIn(text: string): string {
	const day = /^\d{4}-\d{2}-\d{2}(?!\d)/.exec(text.trim())?.[0];
	if (day === undefined) return "";
	const date = new Date(`${day}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : "";
}
