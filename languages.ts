// Languages as the library names them: BCP 47 tags in one spelling each, what a reader calls them, which way they run,
// and what the plugin's own texts are in. Pure.

/** The languages the plugin's own texts are in (`messages.ts`, `vi.ts`). */
export const TEXTS = ["en", "vi"] as const;
export type Texts = (typeof TEXTS)[number];

/** The longest tag kept. */
export const TAG_MAX = 35;

/**
 * `text` as a language's one tag here, `undefined` for no tag: canonical, and without what the language alone implies
 * (`vi-VN` is `vi`, `zh-Hant` is `zh-TW`, `pt-PT` stays), so two writings of one language are one.
 */
export function languageTag(text: string): string | undefined {
	const written = text.trim().replaceAll("_", "-");
	if (written === "" || written.length > TAG_MAX) return undefined;
	try {
		const { language, script, region } = new Intl.Locale(written);
		// A variant or an extension says how a reader likes it, not which language a text is in.
		return new Intl.Locale(language, { ...(script && { script }), ...(region && { region }) }).minimize().toString();
	} catch {
		return undefined;
	}
}

/** The language to begin with for a person whose device is in `tag`: as offered by name, its region left out (`en-GB`: `en`). */
export function usualLanguage(tag: string): string {
	const own = languageTag(tag);
	if (own === undefined) return "en";
	if (COMMON_LANGUAGES.includes(own)) return own;
	const { language, script } = new Intl.Locale(own).maximize();
	return languageTag(script === undefined ? language : `${language}-${script}`) ?? own;
}

/** `tag`'s name as readers of `texts` call it; the tag itself where nobody named it. */
export function languageName(tag: string, texts: string): string {
	try {
		return new Intl.DisplayNames([texts], { type: "language" }).of(tag) ?? tag;
	} catch {
		return tag;
	}
}

const RIGHT_TO_LEFT = new Set(["Arab", "Hebr", "Syrc", "Thaa", "Nkoo", "Adlm", "Rohg", "Mand", "Samr"]);

/** Which way text in `tag` runs; `auto` where the language isn't known. */
export function directionOf(tag: string): "ltr" | "rtl" | "auto" {
	if (tag === "") return "auto";
	try {
		return RIGHT_TO_LEFT.has(new Intl.Locale(tag).maximize().script ?? "") ? "rtl" : "ltr";
	} catch {
		return "auto";
	}
}

/** The plugin's texts for a reader whose Pi is in `locale`: that language where the plugin has it, else English. */
export function textsFor(locale: string): Texts {
	const base = locale.split("-")[0];
	return TEXTS.find((one) => one === base) ?? "en";
}

/** Languages offered by name; any other is typed as a tag. */
export const COMMON_LANGUAGES: readonly string[] = [
	..."ar bn cs da de el en es fa fi fil fr he hi hu id it ja km ko lo ms my nb nl pl pt pt-PT ro ru".split(" "),
	..."sv sw ta te th tr uk ur vi zh zh-TW".split(" "),
];
