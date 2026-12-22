// What the server reads out of a post's Markdown without rendering it: its title, the pictures it names, and its words
// for the search. The page renders it with Elanor's Markdown; a picture this file misses would still show as missing
// there.

/** A picture a post names: its address as written, and whether it stands in raw HTML (which the reader never draws). */
type NamedImage = { readonly address: string; readonly html: boolean };

/** Runs of a picture's description, an address and its title are bounded, so hostile text can't stall the reading. */
const INLINE =
	/!\[(?:[^[\]\\]|\\.|\[[^\]]{0,500}\]){0,2000}\]\(\s{0,20}(?:<([^<>\n]{1,4000})>|((?:[^\s()\\]|\\.|\([^\s()]{0,500}\)){1,4000}))/g;
const REFERENCE = /!\[([^\]]{0,2000})\](?!\()(?:\[([^\]]{0,500})\])?/g;
const DEFINITION = /^ {0,3}\[([^\]]{1,500})\]:[ \t]{0,20}<?([^\s>]{1,4000})>?/gm;
const HTML = /<img\b[^>]{0,2000}?\bsrc\s{0,5}=\s{0,5}["']?([^"'\s>]{1,4000})/gi;

/** The pictures `markdown` names outside its code, each address once, in order. */
export function imagesIn(markdown: string): readonly NamedImage[] {
	const text = withoutCode(markdown);
	const found = new Map<string, NamedImage>();
	const add = (address: string, html: boolean) => {
		if (!found.has(address)) found.set(address, { address, html });
	};
	for (const [, bracketed, bare] of text.matchAll(INLINE))
		add((bracketed ?? bare!).replace(/\\([!-/:-@[-`{-~])/g, "$1"), false);
	const definitions = new Map<string, string>();
	for (const [, label, address] of text.matchAll(DEFINITION)) {
		const key = labelKey(label!);
		if (!definitions.has(key)) definitions.set(key, address!);
	}
	if (definitions.size > 0)
		for (const [, alt, label] of text.matchAll(REFERENCE)) {
			const address = definitions.get(labelKey(label === undefined || label === "" ? alt! : label));
			if (address !== undefined) add(address, false);
		}
	for (const [, address] of text.matchAll(HTML)) add(address!, true);
	return [...found.values()];
}

/** A link reference's label as two compare. */
function labelKey(label: string): string {
	return label.trim().replace(/\s+/g, " ").toLowerCase();
}

/** `markdown` with its fenced blocks and inline code blanked, the lines kept. */
function withoutCode(markdown: string): string {
	let fence: string | undefined;
	return markdown
		.split("\n")
		.map((line) => {
			const mark = /^[\s>]*(?:[-*+]\s+|\d+[.)]\s+)?(`{3,}|~{3,})(.*)$/.exec(line);
			if (fence !== undefined) {
				if (mark !== null && mark[1]!.startsWith(fence) && mark[2]!.trim() === "") fence = undefined;
				return "";
			}
			if (mark !== null && !(mark[1]!.startsWith("`") && mark[2]!.includes("`"))) {
				fence = mark[1]!;
				return "";
			}
			return line.replace(/(`+)(?!`).*?[^`]\1(?!`)/g, "");
		})
		.join("\n");
}

/** `markdown`'s first level-one heading outside code, as plain text; `undefined` without one. */
export function headingOf(markdown: string): string | undefined {
	const heading = /^ {0,3}#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(withoutCode(markdown))?.[1];
	return heading === undefined ? undefined : plainText(heading).trim() || undefined;
}

/** `markdown`'s words as a search reads them: code kept, addresses and most of the markup gone. */
export function plainText(markdown: string): string {
	return markdown
		.replace(/!?\[((?:[^[\]\\]|\\.){0,2000})\]\([^)\n]{0,4000}\)/g, "$1")
		.replace(/^[ \t]*(?:>[ \t]?)+/gm, "")
		.replace(/^[ \t]*(?:#{1,6}[ \t]+|[-*+][ \t]+|`{3,}.*$|~{3,}.*$)/gm, "")
		.replace(/\*\*|__|`/g, "")
		.replace(/\s+/g, " ")
		.trim();
}
