// A post's contents: its level-two headings, beside the text where the pane has room, else behind a button in the bar.
// Read from the text as drawn, so an entry says what its heading says; the one the reader is in is marked.
import { TableOfContents } from "@earendil-works/elanor-react";
import { Popover, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BarButton } from "./bar-button.tsx";
import { ContentsIcon } from "./icons.tsx";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { scrollerOf, shownIn } from "./scroller.ts";

/** Fewer parts than this need no contents. */
const PARTS_MIN = 4;

export type Contents = {
	/** The parts' names in order; none for a post with too few. */
	readonly parts: readonly string[];
	/** The part being read; -1 before the first. */
	readonly current: number;
	readonly go: (part: number) => void;
	/** To be called when other words stand in the text. */
	readonly drawn: () => void;
};

/** The contents of `text`, whose reader reads under a bar found in `box`. */
export function useContents(text: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>): Contents {
	const [parts, setParts] = useState<readonly string[]>([]);
	const [current, setCurrent] = useState(-1);
	const headings = useRef<readonly HTMLElement[]>([]);
	const line = useCallback(() => {
		const bar = box.current?.querySelector("[data-blogs-bar]")?.getBoundingClientRect().bottom;
		return bar ?? (text.current === null ? 0 : shownIn(scrollerOf(text.current)).top);
	}, [box, text]);
	const drawn = useCallback(() => {
		const found = [...(text.current?.querySelectorAll("h2") ?? [])];
		headings.current = found.length < PARTS_MIN ? [] : found;
		const names = headings.current.map((heading) => heading.textContent?.trim() ?? "");
		setParts((before) =>
			before.length === names.length && before.every((one, at) => one === names[at]) ? before : names,
		);
	}, [text]);
	useEffect(() => {
		if (parts.length === 0) return;
		let frame = 0;
		const follow = () => {
			frame = 0;
			// The last heading at or above a line a little under the bar; they stand in order, so half of them each time.
			const at = line() + 48;
			let low = 0;
			let high = headings.current.length;
			while (low < high) {
				const middle = (low + high) >> 1;
				if (headings.current[middle]!.getBoundingClientRect().top <= at) low = middle + 1;
				else high = middle;
			}
			setCurrent(low - 1);
		};
		const later = () => {
			if (frame === 0) frame = requestAnimationFrame(follow);
		};
		follow();
		document.addEventListener("scroll", later, { capture: true, passive: true });
		window.addEventListener("resize", later);
		return () => {
			cancelAnimationFrame(frame);
			document.removeEventListener("scroll", later, true);
			window.removeEventListener("resize", later);
		};
	}, [parts, line]);
	const go = useCallback(
		(part: number) => {
			const heading = headings.current[part];
			if (heading === undefined) return;
			scrollerOf(heading).scrollTop += heading.getBoundingClientRect().top - line() - 24;
			// The keyboard goes on from there.
			heading.tabIndex = -1;
			heading.focus({ preventScroll: true });
		},
		[line],
	);
	return { parts, current, go, drawn };
}

/** The contents beside the text, following the reader, scrolling inside themselves where they are long. */
export function ContentsBeside({ contents }: { readonly contents: Contents }) {
	const { t } = useMessages(messages);
	const list = useCurrentInSight(contents.current);
	return (
		<TableOfContents.Root
			aria-label={t("contents")}
			className={styles.contents}
			data-blogs-contents="beside"
			ref={list}
		>
			<Parts contents={contents} />
		</TableOfContents.Root>
	);
}

/** The contents behind a button of the bar. */
export function ContentsButton({ contents }: { readonly contents: Contents }) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger render={<BarButton className={styles.contentsButton} label={t("contents")} plain />}>
				<ContentsIcon />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="end" sideOffset={4}>
					<Popover.Popup aria-label={t("contents")} className={styles.contentsPopup} data-blogs-contents="popup">
						<ContentsList contents={contents} onGo={() => popup.onOpenChange(false)} />
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

function ContentsList({ contents, onGo }: { readonly contents: Contents; readonly onGo: () => void }) {
	const { t } = useMessages(messages);
	const list = useCurrentInSight(contents.current);
	return (
		<TableOfContents.Root aria-label={t("contents")} className={styles.contentsList} ref={list}>
			<Parts contents={contents} onGo={onGo} />
		</TableOfContents.Root>
	);
}

function Parts({ contents, onGo }: { readonly contents: Contents; readonly onGo?: () => void }) {
	return (
		<TableOfContents.List>
			{contents.parts.map((name, part) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a part is its place
				<TableOfContents.Item key={part}>
					<TableOfContents.Link
						active={part === contents.current}
						// A place in the page, no address of its own: the press is taken here.
						href={`#${part + 1}`}
						onClick={(event) => {
							event.preventDefault();
							onGo?.();
							contents.go(part);
						}}
					>
						{name}
					</TableOfContents.Link>
				</TableOfContents.Item>
			))}
		</TableOfContents.List>
	);
}

/** A list that keeps its marked entry in its own sight, moving nothing around it. */
function useCurrentInSight(current: number): RefObject<HTMLElement | null> {
	const list = useRef<HTMLElement>(null);
	useLayoutEffect(() => {
		const element = list.current;
		const entry = element?.querySelectorAll("a")[current];
		if (element == null || entry === undefined) return;
		const [box, own] = [element.getBoundingClientRect(), entry.getBoundingClientRect()];
		if (own.top < box.top) element.scrollTop += own.top - box.top - own.height;
		else if (own.bottom > box.bottom) element.scrollTop += own.bottom - box.bottom + own.height;
	}, [current]);
	return list;
}
