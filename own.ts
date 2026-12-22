// What the plugin's own facets share: how a picture's address in a post is read, how web addresses are
// compared, how titles, authors and names are shown and kept. Pure.
import { folded } from "./words.ts";

/**
 * A picture's address in a post's Markdown: a path below the post's folder (`local`, normalised: decoded, no query, no
 * `.` or `..`), one leading out of it, another place's address, or nothing.
 */
type ImageAddress =
	| { readonly kind: "local"; readonly path: string }
	| { readonly kind: "outside" }
	| { readonly kind: "remote" }
	| { readonly kind: "none" };

/** Reads `raw`, a picture's address as the Markdown has it (see `ImageAddress`). */
export function imageAddress(raw: string): ImageAddress {
	const written = raw.trim();
	if (written === "") return { kind: "none" };
	if (/^[a-z][a-z0-9+.-]*:/i.test(written) || written.startsWith("//")) return { kind: "remote" };
	let path = written.replace(/[?#].*$/s, "");
	try {
		path = decodeURIComponent(path);
	} catch {
		// A lone `%` in a file's name: the name as written.
	}
	if (path.startsWith("/") || path.includes("\\") || path.includes("\0")) return { kind: "outside" };
	const names: string[] = [];
	for (const name of path.split("/")) {
		if (name === "" || name === ".") continue;
		if (name !== "..") names.push(name);
		else if (names.pop() === undefined) return { kind: "outside" };
	}
	return names.length === 0 ? { kind: "none" } : { kind: "local", path: names.join("/") };
}

/** Query parameters that say where a visit came from, not which page it is. */
const TRACKING = /^(utm_.*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ref_src|ref_url|_hsenc|_hsmi)$/i;

/** `text` as an http(s) address, or `undefined`. */
export function webAddress(text: string): URL | undefined {
	const url = URL.parse(text.trim());
	return url !== null && (url.protocol === "https:" || url.protocol === "http:") ? url : undefined;
}

/**
 * Web address `text` as two addresses of one page compare: no scheme, `www.`, fragment, tracking parameters or trailing
 * slash, the parameters sorted, X's old hosts as `x.com`. `""` for no web address.
 */
export function addressKey(text: string): string {
	const url = webAddress(text);
	if (url === undefined) return "";
	let host = url.host.replace(/^www\./, "");
	if (/^(mobile\.)?(twitter|x)\.com$/.test(host)) host = "x.com";
	const params = [...url.searchParams].filter(
		([name]) => !TRACKING.test(name) && !(host === "x.com" && (name === "s" || name === "t")),
	);
	params.sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1));
	const query = new URLSearchParams(params).toString();
	return `${host}${url.pathname.replace(/\/+$/, "")}${query === "" ? "" : `?${query}`}`;
}

/** The host of web address `text` without `www.`; `""` for no web address. */
export function siteOf(text: string): string {
	return webAddress(text)?.host.replace(/^www\./, "") ?? "";
}

/** `title` without the ending earlier translations into Vietnamese were saved with; a new one has the original's alone. */
export function shownTitle(title: string): string {
	return title.normalize("NFC").replace(/\s*[—–-]\s*bản dịch tiếng việt\s*$/i, "") || title;
}

/** A name or a sentence as kept: one line, one space between words. */
export function oneLine(name: string): string {
	return name.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** What two names of one topic share: no case, no diacritics. */
export function topicKey(name: string): string {
	return folded(oneLine(name));
}

/** `author` short enough for a line of facts: no handles, the first name of three or more. */
export function shownAuthor(author: string): { readonly name: string; readonly others: boolean } {
	const names = author
		.replace(/\s*\(@[^()]*\)/g, "")
		.split(/\s*,\s*/)
		.filter((name) => name !== "");
	return names.length > 2 ? { name: names[0]!, others: true } : { name: names.join(", ") || author, others: false };
}

/** The addresses `post`'s original stands at, as they compare. */
export function originalsOf(post: { readonly sourceUrl: string; readonly alternateUrls: readonly string[] }): string[] {
	return [post.sourceUrl, ...post.alternateUrls].map(addressKey).filter((key) => key !== "");
}
