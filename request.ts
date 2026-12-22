// The request that starts a translation: what a started session gets as the person's message, and what a person copies to
// give any agent. In the language of the person's own texts, as they read it.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { LibraryKind } from "./contract.ts";
import { languageName, type Texts } from "./languages.ts";
import { textsIn } from "./messages.ts";

/** Has an agent translate `url` into `language` and save it, under `topic` when one was chosen. */
export function translationRequest(
	{ url, language, topic = "" }: { readonly url: string; readonly language: string; readonly topic?: string },
	texts: Texts,
): string {
	const t = textsIn(texts);
	const tool = (verb: string, args: string) => `tools.${agentTool(LibraryKind.name, verb)}(${args})`;
	return [
		t.requestTranslate(languageName(language, texts), url),
		"",
		t.requestRules(tool("rules", `{ language: "${language}" }`), tool("save", "…"), language),
		...(topic === "" ? [] : [t.requestTopic(topic)]),
		t.requestData,
	].join("\n");
}
