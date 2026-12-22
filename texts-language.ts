// Which language a person reads this plugin in, on their page: the one they chose, else the one it was in before it knew
// two (`KnownTexts`), else their Pi's where the plugin has it, else English. It stands in for the plugin's texts in the
// very language the page is in, so every place that draws them follows (the rail, Home, a role's ticks, a refusal), and
// Pi is offered no language it lacks (`messages.ts`).
import {
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	type Translation,
	Translations,
} from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { KnownTexts, ReadingLanguage } from "./contract.ts";
import { TEXTS, type Texts, textsFor } from "./languages.ts";
import { CATALOGS, messages } from "./messages.ts";
import { blogsPlugin } from "./plugin.ts";

/** What the page was in last, on this device: shown until the person's choice is known, so no other flashes by. */
const REMEMBERED = "hoan.blogs.texts";

const isTexts = (value: unknown): value is Texts => TEXTS.some((one) => one === value);

function remembered(): Texts | undefined {
	try {
		const kept = localStorage.getItem(REMEMBERED);
		return isTexts(kept) ? kept : undefined;
	} catch {
		// Storage refused: English until the choice is known.
		return undefined;
	}
}

function remember(texts: Texts): void {
	try {
		localStorage.setItem(REMEMBERED, texts);
	} catch {
		// Storage refused or full: the next page starts in English for a moment.
	}
}

/** `texts` in the places a page in `locale` looks: its own language's, and English, where every page ends. */
function standIns(texts: Texts, locale: string): readonly Translation[] {
	return [...new Set([locale, "en"])].map((one) => ({
		namespace: messages.namespace,
		locale: one,
		messages: CATALOGS[texts],
		override: true,
	}));
}

/** What a person may choose: a language, or whichever their Pi is in. */
export type Choice = Texts | "pi";

/** What the page has told so far; `locale`: what Pi is in here, `chosen`: the person's choice (`undefined`: not known). */
type Told = { readonly locale: string; readonly chosen: Choice | null | undefined; readonly known: string };

let told: Told = { locale: "en", chosen: undefined, known: "" };
let tell: (texts: Texts, locale: string) => void = () => {};

/** What holds while a person chose none. */
function effective(known: string): Choice {
	return isTexts(known) ? known : "pi";
}

/** `chosen`, or what holds without one: what the choice shows as picked. */
export function shownChoice(chosen: Choice | null): Choice {
	return chosen ?? effective(told.known);
}

function change(next: Partial<Told>): void {
	told = { ...told, ...next };
	const { locale, chosen, known } = told;
	if (chosen === undefined) tell(remembered() ?? "en", locale);
	else {
		const choice = chosen ?? effective(known);
		const texts = choice === "pi" ? textsFor(locale) : choice;
		remember(texts);
		tell(texts, locale);
	}
}

/** Has the page draw the plugin's texts in the person's language (see the file's head). */
export function followTexts(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, blogsPlugin.id("texts"), (self) => {
		const now = { texts: remembered() ?? "en", locale: told.locale };
		const catalogs = self.writable(standIns(now.texts, now.locale));
		tell = (texts, locale) => {
			if (texts === now.texts && locale === now.locale) return;
			Object.assign(now, { texts, locale });
			catalogs.set(standIns(texts, locale));
		};
		self.contribute(Translations, catalogs);
	});
	// Apart from the texts themselves, which show before a server answers.
	contribute(host, blogsPlugin.id("texts-choice"), (self) => {
		const mine = self.get(MyPreferences, { key: ReadingLanguage.name });
		const { texts } = self.get(KnownTexts, {});
		const both = self.derive([mine.current, texts], ([current, known]) => ({
			chosen: readPreferenceValue(ReadingLanguage, current),
			known,
		}));
		self.on(both, ({ value }) => change(value));
	});
}

/** Tells what Pi itself is in on this page. */
export function PiLanguageHold() {
	const { locale } = useMessages(messages);
	useEffect(() => {
		if (locale !== undefined) change({ locale });
	}, [locale]);
	return null;
}

/** What the plugin's texts are in on this page now: for names of languages, and what the server names for the person. */
export function useTexts(): Texts {
	const { t } = useMessages(messages);
	// The catalog in use says it itself: no second source that could differ from what is drawn.
	return t("kindTitle") === CATALOGS.vi.kindTitle ? "vi" : "en";
}
