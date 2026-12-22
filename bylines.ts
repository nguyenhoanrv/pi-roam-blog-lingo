// The lines a post's own text opens with that only repeat its facts (when it came out, who wrote it, how long it takes,
// where it stood): the reader's header says all of that, so the reader leaves them out. For display alone; what is
// stored, searched, exported and read by agents keeps them.
//
// Conservative on purpose: only among the opening blocks, only a short paragraph, and only when every part of it is such
// a fact, a source among them being the post's own address. A lead-in, a subtitle or a disclaimer stays.
import type { PostRow } from "./contract.ts";
import { addressKey, shownTitle } from "./own.ts";
import { folded } from "./words.ts";

/** How many blocks after the title are looked at. */
const OPENING = 8;
/** The longest line of facts, in characters as read; one naming many authors is about 200. */
const SHORT = 260;

type Facts = Pick<PostRow, "title" | "author" | "sourceUrl" | "alternateUrls">;

/** `markdown` without its bylines (see the file's head), and those taken out. */
export function withoutBylines(
	markdown: string,
	facts: Facts,
): { readonly markdown: string; readonly hidden: readonly string[] } {
	const lines = markdown.split("\n");
	const hidden: string[] = [];
	const gone = new Set<number>();
	let kept = 0;
	let headings = 0;
	for (const { from, to } of opening(lines)) {
		const block = lines.slice(from, to).join("\n");
		if (/^ {0,3}#{1,6}\s/.test(block)) {
			// Facts stand before the text's first part or right at its start, never further in.
			if (++headings > 1) break;
			kept++;
			continue;
		}
		// A rule that only closed the bylines.
		const rule = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(block);
		if (rule ? kept === 0 && hidden.length > 0 : isByline(block, facts)) {
			hidden.push(block);
			for (let line = from; line < to; line++) gone.add(line);
		} else kept++;
	}
	if (hidden.length === 0) return { markdown, hidden };
	return { markdown: lines.filter((_, line) => !gone.has(line)).join("\n"), hidden };
}

/** The first blocks of `lines`, as runs of lines: a heading is one of its own, blank lines part the others. */
function* opening(lines: readonly string[]): Generator<{ readonly from: number; readonly to: number }> {
	let from = -1;
	for (let at = 0, found = 0; at <= lines.length && found < OPENING; at++) {
		const line = lines[at] ?? "";
		const heading = /^ {0,3}#{1,6}\s/.test(line);
		if (from !== -1 && (heading || line.trim() === "")) {
			yield { from, to: at };
			found++;
			from = -1;
		}
		// Code has blank lines of its own: nothing after its start is an opening.
		if (/^\s*(?:`{3,}|~{3,})/.test(line)) return;
		if (heading) {
			yield { from: at, to: at + 1 };
			found++;
		} else if (from === -1 && line.trim() !== "") from = at;
	}
}

/** Whether paragraph `block` says nothing but facts of the post. */
export function isByline(block: string, facts: Facts): boolean {
	// A quote, a list, a table, a picture, raw HTML.
	if (/^\s*(?:>|[-*+]\s|\d+[.)]\s|\||<)/.test(block) || block.includes("![")) return false;
	const own = new Set([facts.sourceUrl, ...facts.alternateUrls].map(addressKey).filter((key) => key !== ""));
	// Each link as its words between two marks: ⟦own words⟧ for the post's own address, ⟨words⟩ for any other.
	const plain = block
		.replace(/\[([^\]]*)\]\(\s*<?([^\s)>]+)>?[^)]*\)/g, (_, words: string, address: string) =>
			own.has(addressKey(address)) ? `⟦${words}⟧` : `⟨${words}⟩`,
		)
		.replace(/https?:\/\/\S+/g, (address) => (own.has(addressKey(address)) ? "⟦⟧" : address))
		.replace(/\*+|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
		.replace(/\\([^\p{L}\p{N}\s])/gu, "$1")
		.normalize("NFC")
		.trim();
	if (plain.length > SHORT || plain === "") return false;
	if (isCredit(plain)) return true;
	const parts = plain
		.split(/\s+[·•|]\s+|\n/)
		.map((part) => part.trim())
		.filter((part) => part !== "");
	const kinds = parts.map((part) => kindOf(part, facts));
	// The title or a name alone is a line of the text; with a date, a source or the reading time it is a byline.
	return kinds.every((kind) => kind !== undefined) && kinds.some((kind) => kind === "fact");
}

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE = `(?:(?:ngày\\s+)?\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4}|\\d{4}-\\d{2}-\\d{2}|(?:ngày\\s+)?\\d{1,2}\\s+tháng\\s+\\d{1,2},?\\s+(?:năm\\s+)?\\d{4}|${MONTH}\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\s+${MONTH},?\\s+\\d{4})`;
const HANDLE = "@[\\p{L}\\p{N}_.]+";
const MINUTES = "(?:khoảng\\s+|~\\s*)?\\d{1,3}\\s*(?:phút|min(?:ute)?s?)";

/** Parts that are facts whatever the post. */
const FACTS = [
	// A date, who put it here after it, and at most a few words on where it came out.
	new RegExp(
		`^(?:(?:đăng|đăng ngày|xuất bản|published|posted|date|ngày)(?:\\s+on)?\\s*:?\\s*)?${DATE}(?:\\s+${HANDLE})?$`,
		"iu",
	),
	new RegExp(
		`^(?:đăng|xuất bản|published|posted)(?:\\s+(?:ngày|on))?\\s*:?\\s*${DATE}\\s+(?:trên|on)(?:\\s+[^\\s.]+){1,5}$`,
		"iu",
	),
	new RegExp(`^${HANDLE}$`, "u"),
	new RegExp(`^(?:thời gian đọc|reading time)\\s*:?\\s*${MINUTES}\\.?$`, "iu"),
	new RegExp(`^${MINUTES}\\s+(?:đọc|read)\\.?$`, "iu"),
	// The original at the post's own address, whatever its link says.
	/^(?:(?:bài gốc|nguồn|source|original)\s*:?\s*)?⟦[^⟧]*⟧\.?$/iu,
	// Named, or told in a few words, never in a sentence of its own.
	/^(?:tác giả|người viết|author|by)(?:\s+gốc)?\s*:\s*[^:.]{1,140}(?:\([^)]*\))?$/iu,
	/^(?:nguồn|source)\s*:\s*[^:.]{1,140}\.?$/iu,
];

function kindOf(part: string, facts: Facts): "fact" | "name" | undefined {
	if (FACTS.some((fact) => fact.test(part))) return "fact";
	// A name may be linked, and say in brackets what its bearer does.
	const words = part.replace(/[⟦⟧⟨⟩]/g, "").replace(/\s*\([^)]*\)/g, "");
	const named = folded(words).trim();
	if (named === "") return undefined;
	const title = shownTitle(facts.title).replace(/\s*\([^)]*\)/g, "");
	if (named === folded(title).trim()) return "name";
	const authors = folded(facts.author.replace(/\s*\([^)]*\)/g, "")).trim();
	if (authors === "") return undefined;
	if (named === authors) return "name";
	// The author and the paper: "Ann Lee, The Weekly".
	const after = named.startsWith(`${authors}, `) ? named.slice(authors.length + 2) : undefined;
	return after !== undefined && after.split(" ").length <= 5 && !/[.:!?]/.test(after) ? "name" : undefined;
}

/** Whether `plain` is a credit: one sentence that opens by saying what this is a translation of, and links to it. */
function isCredit(plain: string): boolean {
	if (
		!plain.includes("⟦") ||
		!/^(?:bài gốc\s*:|nguồn\s*:|dịch\s|bản dịch\s|bài dịch\s|translated from\s)/iu.test(plain)
	)
		return false;
	// A sentence more is a note of the translator's.
	return !/[.!?…]\s+\S/.test(plain.replace(/⟦[^⟧]*⟧|"[^"]*"|“[^”]*”/g, ""));
}
