// Words of any language: how text is folded for a search, how a search is cut into words, and how many a text has. Pure.

/** Marks a reader may leave out when typing: accents of Latin, Greek and Cyrillic, vowel points of Arabic and Hebrew. */
const LOOSE =
	/[\u0300-\u036f\u0483-\u0487\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed]|[\u1ab0-\u1aff]|[\u1dc0-\u1dff]/gu;

/** Letters that are another's variant, though no mark says so. */
const PLAIN: Readonly<Record<string, string>> = {
	đ: "d",
	ð: "d",
	ł: "l",
	ø: "o",
	ı: "i",
	ß: "ss",
	æ: "ae",
	œ: "oe",
	"\u0640": "",
};

/**
 * `text` as a search compares it: one width, lower case, without the marks a reader may leave out (`Dịch` and `đích` as
 * `dich`). Marks that make another letter stay: a kana's, a Thai or an Indic vowel's. Its length may differ from the
 * text's: `placeIn` finds a place back.
 */
export function folded(text: string): string {
	// ASCII, most of most texts, needs no look at each letter.
	return text
		.normalize("NFC")
		.replace(/[^\0-\x7f]+/g, (run) => [...run].map(foldedSign).join(""))
		.toLowerCase();
}

function foldedSign(sign: string): string {
	const low = sign.normalize("NFKC").toLowerCase();
	const bare = low.normalize("NFD").replace(LOOSE, "").normalize("NFC");
	return [...bare].map((one) => PLAIN[one] ?? one).join("");
}

/** The place in `text` (NFC) that place `at` of `folded(text)` stands for. */
export function placeIn(text: string, at: number): number {
	let from = 0;
	let found = 0;
	for (const sign of text) {
		if (found >= at) break;
		found += sign <= "\x7f" ? 1 : foldedSign(sign).length;
		from += sign.length;
	}
	return from;
}

/** `text` in one spelling per letter (NFC), lower case, each code unit staying one: a place here is one in the text. */
export function lowered(text: string): string {
	return text.normalize("NFC").replace(/[A-Z]|[^\0-\x7f]/g, (unit) => {
		const next = unit.toLowerCase();
		return next.length === unit.length ? next : unit;
	});
}

/** Scripts written without spaces between words. */
const UNSPACED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}ー]/u;

/** The words of a search, folded and as typed: between spaces, and as the script's own rules part them where it has none. */
export function searchWords(query: string): readonly { readonly folded: string; readonly typed: string }[] {
	return lowered(query)
		.split(/\s+/)
		.flatMap((run) => (UNSPACED.test(run) ? segments(run) : [run]))
		.map((typed) => ({ typed, folded: folded(typed) }))
		.filter((word) => word.folded !== "");
}

function segments(run: string): readonly string[] {
	const words = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(run)];
	const named = words.filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
	return named.length === 0 ? [run] : named;
}

/** Signs of a script without spaces that take a reader as long as one word: about 500 a minute, Thai's letters 1,100. */
const SIGNS_A_WORD = 2.2;
const LETTERS_A_WORD = 4.8;

/** How many words `text` has, as long as a reader takes for them: between spaces, else counted by signs. */
export function wordsIn(text: string): number {
	const signs = text.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/gu)?.length ?? 0;
	const letters = text.match(/[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/gu)?.length ?? 0;
	const spaced =
		signs + letters === 0
			? text
			: text.replace(
					/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]+/gu,
					" ",
				);
	// A mark standing alone between spaces is no word.
	const words = spaced.match(/\S*[\p{L}\p{N}]\S*/gu)?.length ?? 0;
	return words + Math.round(signs / SIGNS_A_WORD + letters / LETTERS_A_WORD);
}
