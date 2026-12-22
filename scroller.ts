// The element a view scrolls in, which the view doesn't own (the app's or the chrome's), and keeping the reader's place
// in it while the view's width changes.

/** The nearest element around `element` that scrolls up and down; the document's when none does. */
export function scrollerOf(element: Element): Element {
	for (let at = element.parentElement; at !== null; at = at.parentElement) {
		const { overflowY } = getComputedStyle(at);
		if (overflowY === "auto" || overflowY === "scroll") return at;
	}
	return document.scrollingElement ?? document.documentElement;
}

/** The part of the window `scroller` shows its content in: its top and bottom, in the viewport's pixels. */
export function shownIn(scroller: Element): { readonly top: number; readonly bottom: number } {
	if (scroller === document.scrollingElement) return { top: 0, bottom: innerHeight };
	const box = scroller.getBoundingClientRect();
	return { top: Math.max(0, box.top), bottom: Math.min(innerHeight, box.bottom) };
}

/** What a text's blocks are, each a place to keep. */
const BLOCKS = "p, li, pre, tr, h1, h2, h3, h4, h5, h6, img";

/**
 * Notes where the reader is in `text`, so the answer puts it back at its height once the text was laid out anew: the
 * block `at` stands in while it is in view, else the first that begins in view below `head` (a bar over the text), else
 * the one that fills it.
 */
export function keepPlace(text: Element, head: number, at?: Node): () => void {
	const scroller = scrollerOf(text);
	const shown = shownIn(scroller);
	const top = Math.max(shown.top, head);
	const begins = (one: Element) => {
		const box = one.getBoundingClientRect();
		return box.top >= top && box.top < shown.bottom;
	};
	const blocks = [...text.querySelectorAll(BLOCKS)];
	const own = (at instanceof Element ? at : at?.parentElement)?.closest(BLOCKS);
	const block =
		(own != null && text.contains(own) && begins(own) ? own : undefined) ??
		blocks.find(begins) ??
		blocks.find((one) => one.getBoundingClientRect().bottom > top);
	if (block === undefined) return () => {};
	const before = block.getBoundingClientRect().top;
	return () => {
		scroller.scrollTop += block.getBoundingClientRect().top - before;
	};
}
