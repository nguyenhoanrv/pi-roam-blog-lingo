// A translation started from the library: a session made by the person who asked, where the library is open, and their
// request placed in it as their message. Both act with that person's own rights: the session is made through their own
// `Workspace` (refused where they may make none), and the request is sent only while they may send to its agent.
// Who asked is the call's principal, never an argument.
import {
	type Ctx,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	reportError,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import type { Texts } from "./languages.ts";
import { messages, textsIn } from "./messages.ts";
import { oneLine, siteOf, webAddress } from "./own.ts";
import { translationRequest } from "./request.ts";
import { makeSession, sendAs } from "./sessions.ts";

/** Starts it (see the file's head); `sent: false`: the session is there, the request couldn't be placed in it. */
export async function startTranslation(
	{ host, workspace }: { readonly host: Pick<ServerRuntime["host"], "root">; readonly workspace: WorkspaceId },
	{
		url,
		model,
		topic = "",
		language,
		texts = "en",
	}: {
		readonly url: string;
		readonly model?: ModelChoice;
		readonly topic?: string;
		/** A tag as kept; the library's own where the person chose none. */
		readonly language: string;
		readonly texts?: Texts;
	},
	ctx: Ctx<PiRoamPrincipal>,
): Promise<{ session: WorkspaceId; sent: boolean }> {
	const person = ctx.principal;
	if (person?.kind !== "person") throw forbidden("blogs: only a person starts a translation here");
	const address = webAddress(url);
	if (address === undefined)
		throw invalid("args", `blogs: no web address`, { message: messages.message("badAddress") });
	const text = translationRequest({ url: address.href, language, topic: oneLine(topic) }, texts);
	const { session } = await makeSession(
		workspace,
		textsIn(texts).translationName(siteOf(address.href)),
		{ model, refusal: messages.message("noSession") },
		ctx,
	);
	try {
		await sendAs(host, person, session, { text }, ctx);
		return { session, sent: true };
	} catch (error) {
		// The session is made and theirs: the page opens it and gives them the request to send themselves.
		reportError("blogs: a translation's request", error, ctx);
		return { session, sent: false };
	}
}
