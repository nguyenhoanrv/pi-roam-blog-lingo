// The bar at a selected passage: have it explained, ask about it, copy it.
//
// It stands in the text's own box, after the text in the document's order, so it scrolls with the passage and Tab
// reaches it: Tab from the text goes to its first button while a passage is selected, Escape puts it away. Above the
// passage, below it where there is no room above, and always within what the reader sees; hidden once the passage is
// scrolled out of view. On a touch screen it is docked at the foot of the view: the system draws its own menu and the
// selection's handles at the passage, above or below as it likes, and nothing here may cover them.
import { AutoAwesomeIcon, CheckIcon, ForumIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { CopyIcon } from "./icons.tsx";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import type { Selected } from "./passages.ts";
import { scrollerOf, shownIn } from "./scroller.ts";

/** The room between the bar and the passage, and between the bar and the view's edges, in pixels. */
const GAP = 8;

export function PassageBar({
	selected,
	text,
	onExplain,
	onAsk,
	onDismiss,
	hold,
}: {
	readonly selected: Selected;
	/** The post's text, the bar's box around it its parent. */
	readonly text: RefObject<HTMLElement | null>;
	readonly onExplain: () => void;
	readonly onAsk: () => void;
	readonly onDismiss: () => void;
	readonly hold: (held: boolean) => void;
}) {
	const { t } = useMessages(messages);
	const bar = useRef<HTMLFieldSetElement>(null);
	const touch = useTouch();
	usePlaced(bar, text, selected.range, touch);
	useEffect(() => {
		const key = (event: KeyboardEvent) => {
			const element = bar.current;
			if (element === null || event.isComposing) return;
			const at = document.activeElement;
			const within = at === null || at === document.body || text.current?.parentElement?.contains(at) === true;
			// The keys of a field elsewhere (the chat's composer) are its own.
			if (!within && !(at.contains(element) && !at.matches("input, textarea, [contenteditable]"))) return;
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				onDismiss();
			} else if (event.key === "Tab" && !event.shiftKey && !event.altKey && !element.contains(at)) {
				const first = element.querySelector("button");
				if (first === null || getComputedStyle(element).visibility === "hidden") return;
				event.preventDefault();
				first.focus({ preventScroll: true });
			}
		};
		document.addEventListener("keydown", key, true);
		return () => document.removeEventListener("keydown", key, true);
	}, [onDismiss, text]);
	return (
		<div className={touch ? styles.passageDock : styles.passageLayer}>
			<fieldset
				aria-label={t("passageActions")}
				className={styles.passageBar}
				data-blogs-passage-bar={touch ? "docked" : "at"}
				onBlur={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget)) hold(false);
				}}
				onFocus={() => hold(true)}
				// A press takes neither the focus nor the selection: the passage stays marked and can still be copied.
				onMouseDown={(event) => event.preventDefault()}
				onPointerDown={() => hold(true)}
				// The click comes after this, on a touch screen up to a moment later; a press that slid off makes none.
				onPointerUp={() => setTimeout(() => hold(false), 500)}
				onPointerCancel={() => hold(false)}
				ref={bar}
			>
				<button onClick={onExplain} type="button">
					<AutoAwesomeIcon />
					{t("explain")}
				</button>
				<button onClick={onAsk} type="button">
					<ForumIcon />
					{t("ask")}
				</button>
				<CopyButton words={selected.words} />
			</fieldset>
		</div>
	);
}

/** How long the button says that it copied, or couldn't. */
const TOLD_MS = 1500;

function CopyButton({ words }: { readonly words: string }) {
	const { t } = useMessages(messages);
	const [told, setTold] = useState<"copied" | "failed">();
	useEffect(() => {
		if (told === undefined) return;
		const timer = setTimeout(() => setTold(undefined), TOLD_MS);
		return () => clearTimeout(timer);
	}, [told]);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(words);
			setTold("copied");
		} catch {
			// No clipboard here (a plain http page): the browser's own copy, which takes the selection as it stands.
			setTold(document.execCommand("copy") ? "copied" : "failed");
		}
	};
	return (
		<button onClick={() => void copy()} type="button">
			{told === "copied" ? <CheckIcon /> : <CopyIcon />}
			<span aria-live="polite">{t(told === "copied" ? "copied" : told === "failed" ? "copyFail" : "copy")}</span>
		</button>
	);
}

/**
 * Keeps `bar` at `range` in the box around `text`, as the view scrolls and changes its size; hidden while the passage is
 * out of view. `docked`: its place is its style's.
 */
function usePlaced(
	bar: RefObject<HTMLElement | null>,
	text: RefObject<HTMLElement | null>,
	range: Range,
	docked: boolean,
): void {
	useLayoutEffect(() => {
		const element = bar.current;
		const box = text.current?.parentElement;
		if (element === null || box == null) return;
		const scroller = scrollerOf(box);
		const place = () => {
			// Only the lines with something on them: a selection ending at a block's start has an empty box there.
			const lines = [...range.getClientRects()].filter((line) => line.width > 0);
			const first = lines[0] ?? range.getBoundingClientRect();
			// Over the middle of the selection. One line of it comes in pieces, a word of code or in bold each a box of its
			// own, so the first box alone says little of where it stands.
			const start = Math.min(first.left, ...lines.map((line) => line.left));
			const end = Math.max(first.right, ...lines.map((line) => line.right));
			const top = Math.min(first.top, ...lines.map((line) => line.top));
			const bottom = Math.max(first.bottom, ...lines.map((line) => line.bottom));
			const shown = shownIn(scroller);
			// The reader's own bar sticks to the view's top, over the text.
			const head = box.parentElement?.querySelector("[data-blogs-bar]")?.getBoundingClientRect().bottom ?? 0;
			const from = Math.max(shown.top, head) + GAP;
			const to = shown.bottom - GAP - element.offsetHeight;
			element.style.visibility = lines.length > 0 && (bottom < from || top > shown.bottom) ? "hidden" : "";
			if (docked) return;
			const above = top - GAP - element.offsetHeight;
			const y = above >= from ? above : Math.max(from, Math.min(bottom + GAP, to));
			const around = box.getBoundingClientRect();
			// Beside the text there is room for a bar over its first or last words.
			const pane = (box.closest("[data-blogs-reader]") ?? box).getBoundingClientRect();
			const left = Math.max(pane.left, GAP);
			const right = Math.min(pane.right, document.documentElement.clientWidth - GAP) - element.offsetWidth;
			const x = Math.max(left, Math.min((start + end - element.offsetWidth) / 2, right));
			element.style.transform = `translate(${Math.round(x - around.left)}px, ${Math.round(y - around.top)}px)`;
		};
		let frame = 0;
		const later = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(place);
		};
		place();
		document.addEventListener("scroll", later, true);
		window.addEventListener("resize", later);
		const sizes = new ResizeObserver(later);
		sizes.observe(box);
		return () => {
			cancelAnimationFrame(frame);
			document.removeEventListener("scroll", later, true);
			window.removeEventListener("resize", later);
			sizes.disconnect();
		};
	}, [bar, text, range, docked]);
}

const TOUCH = "(pointer: coarse)";

/** Whether the page is worked by touch, where the system draws a menu of its own at a selection. */
function useTouch(): boolean {
	return useSyncExternalStore(
		followTouch,
		() => matchMedia(TOUCH).matches,
		() => false,
	);
}

function followTouch(changed: () => void): () => void {
	const query = matchMedia(TOUCH);
	query.addEventListener("change", changed);
	return () => query.removeEventListener("change", changed);
}
