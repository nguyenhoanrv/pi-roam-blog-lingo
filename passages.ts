// The passage a reader has selected in a post's text, for the bar that acts on it (`passage-bar.tsx`).
//
// Read from the document's own selection, however it was made (a mouse, Shift and the arrows, a long press), never
// changed: copying works as ever. With a mouse it counts once the button is up, so nothing jumps after the pointer;
// else once the selection rests. A selection reaching out of the text counts for its part inside.
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { PASSAGE_MAX, type Passage } from "./contract.ts";

/** A passage selected, and where it stands. */
export type Selected = {
	readonly passage: Passage;
	/** All its words, however many: what a copy takes. */
	readonly words: string;
	readonly range: Range;
};

/** How long a selection rests before it counts: a long press' handles and held arrow keys move it step by step. */
const REST_MS = 200;

/** The passage selected in `text`, `undefined` while there is none; `dismiss` puts it away until the selection changes. */
export function useSelectedPassage(text: RefObject<HTMLElement | null>): {
	readonly selected: Selected | undefined;
	readonly dismiss: () => void;
	/** Keeps the passage while its bar is pressed or has the focus: either may clear the selection before the press counts. */
	readonly hold: (held: boolean) => void;
} {
	const [selected, setSelected] = useState<Selected>();
	const held = useRef(false);
	// The selection put away: the same one read again (its press ending, say) stays away.
	const away = useRef<Range>(undefined);
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let pressed = false;
		const read = () => {
			if (held.current) return;
			const now = text.current === null ? undefined : selectedIn(text.current);
			if (now !== undefined && away.current !== undefined && sameRange(now.range, away.current)) return;
			away.current = undefined;
			setSelected(now);
		};
		const changed = () => {
			clearTimeout(timer);
			if (held.current) return;
			// Gone at once when it is empty; a new one waits until it rests.
			if (document.getSelection()?.isCollapsed !== false) {
				away.current = undefined;
				return setSelected(undefined);
			}
			if (!pressed) timer = setTimeout(read, REST_MS);
		};
		const down = (event: PointerEvent) => {
			if (event.pointerType === "mouse") pressed = true;
		};
		const up = () => {
			if (!pressed) return;
			pressed = false;
			clearTimeout(timer);
			// After the browser's own handling: a press on a selection clears it only then.
			timer = setTimeout(read, 0);
		};
		document.addEventListener("selectionchange", changed);
		document.addEventListener("pointerdown", down, true);
		document.addEventListener("pointerup", up, true);
		document.addEventListener("pointercancel", up, true);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("selectionchange", changed);
			document.removeEventListener("pointerdown", down, true);
			document.removeEventListener("pointerup", up, true);
			document.removeEventListener("pointercancel", up, true);
		};
	}, [text]);
	const dismiss = useCallback(() => {
		held.current = false;
		away.current = text.current === null ? undefined : selectedIn(text.current)?.range;
		setSelected(undefined);
	}, [text]);
	const hold = useCallback(
		(next: boolean) => {
			if (held.current === next) return;
			held.current = next;
			// What changed meanwhile counts now.
			if (!next) setSelected((before) => (text.current === null ? undefined : selectedIn(text.current) && before));
		},
		[text],
	);
	return { selected, dismiss, hold };
}

function sameRange(a: Range, b: Range): boolean {
	return (
		a.startContainer === b.startContainer &&
		a.startOffset === b.startOffset &&
		a.endContainer === b.endContainer &&
		a.endOffset === b.endOffset
	);
}

/** What the document's selection holds of `text`; `undefined` for nothing but blanks. */
function selectedIn(text: HTMLElement): Selected | undefined {
	const selection = document.getSelection();
	if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return undefined;
	const whole = selection.getRangeAt(0);
	if (!whole.intersectsNode(text)) return undefined;
	const range = whole.cloneRange();
	const from = text.contains(range.startContainer);
	const to = text.contains(range.endContainer);
	if (!from) range.setStart(text, 0);
	if (!to) range.setEnd(text, text.childNodes.length);
	// The selection's own words have the line breaks between blocks and cells; a range's have none.
	const words = (from && to ? selection.toString() : range.toString())
		// Elanor keeps a paragraph's last words together with these: no part of what was written.
		.replaceAll("\u2060", "")
		.replaceAll("\u00a0", " ")
		.replace(/\r\n?/g, "\n")
		.replace(/^\n+|\s+$/g, "");
	if (words.trim() === "") return undefined;
	const holder = range.commonAncestorContainer;
	const code = (holder instanceof Element ? holder : holder.parentElement)?.closest("pre") != null;
	return {
		passage: { text: bounded(words), heading: headingBefore(text, range), cut: words.length > PASSAGE_MAX, code },
		words,
		range,
	};
}

/** The first `PASSAGE_MAX` characters of `words`, never half of a character made of two units. */
function bounded(words: string): string {
	const cut = words.slice(0, PASSAGE_MAX);
	return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/** The words of the last heading of `text` that begins no later than `range` does; `""` before the first. */
function headingBefore(text: HTMLElement, range: Range): string {
	let found = "";
	for (const heading of text.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
		if (range.comparePoint(heading, 0) > 0) break;
		if (
			range.startContainer !== heading &&
			range.comparePoint(heading, 0) === 0 &&
			!heading.contains(range.startContainer)
		)
			break;
		found = heading.textContent?.trim() ?? "";
	}
	return found.slice(0, 500);
}
