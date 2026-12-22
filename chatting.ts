// A reader's chat about a post: one session per person and post, made as them at its first use and kept in the store.
// One they can no longer write to (archived, deleted, withdrawn) is replaced by a new one. It is Private, so no one
// else reads it by being a member of the place; an Admin above still can, as any Private session. It lives in the
// person's chats place (`chats-place.ts`); one an earlier version made beside the library moves there when it is opened.
//
// What the agent must know (which post, how to read it, that quoted text is data) stands in an instructions thing of
// the session, so no message carries it. A passage to explain goes in as the person's message.
import {
	type Ctx,
	forbidden,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { callerKey, type ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { chatInstructions, explainRequest } from "./chat-words.ts";
import { chatsPlace, movedIn } from "./chats-place.ts";
import { type LibraryId, type Passage, PassageEntry, type PostId, type PostRow } from "./contract.ts";
import { languageName, type Texts } from "./languages.ts";
import { messages, textsIn } from "./messages.ts";
import { shownTitle } from "./own.ts";
import { makeSession, mayWrite, type Person, sendAs } from "./sessions.ts";
import type { LibraryStore } from "./store.ts";
import { inTurn, type Turns } from "./turns.ts";

/** Opens the calling person's chat about `post` (see the file's head and `LibraryKind.openChat`). */
export async function openChat(
	{
		host,
		workspace,
		library,
		store,
		turns,
	}: {
		readonly host: Pick<ServerRuntime["host"], "root">;
		readonly workspace: WorkspaceId;
		readonly library: LibraryId;
		readonly store: Reference<typeof LibraryStore>;
		readonly turns: Turns;
	},
	{
		post,
		model,
		explain,
		texts = "en",
	}: {
		readonly post: PostId;
		readonly model?: ModelChoice | null;
		readonly explain?: Passage;
		/** What the person reads the page in: their chat and its place are named so. */
		readonly texts?: Texts;
	},
	ctx: Ctx<PiRoamPrincipal>,
): Promise<{ kind: "open"; session: WorkspaceId; sent: boolean } | { kind: "noModel" }> {
	const person = ctx.principal;
	if (person?.kind !== "person") throw forbidden("blogs: only a person chats about a post here");
	const { row } = await store.text({ library, post }, ctx);
	const key = { library, reader: callerKey(person), post };
	const session = await inTurn(
		turns,
		JSON.stringify([library, key.reader, post]),
		async () => {
			const kept = await store.chatOf(key, ctx);
			const placeOfChats = () => chatsPlace({ workspace, library, store, turns, texts }, person, ctx);
			if (kept.session !== null && (await mayWrite(person, kept.session, ctx))) {
				if (!kept.placed && (await movedIn(workspace, kept.session, placeOfChats, ctx)))
					await store.chatPlaced(key, ctx);
				return kept.session;
			}
			if (model === null) return undefined;
			const made = await newChat(await placeOfChats(), row, { model, texts }, ctx);
			await store.keepChat({ ...key, session: made }, ctx);
			return made;
		},
		ctx,
	);
	if (session === undefined) return { kind: "noModel" };
	return {
		kind: "open",
		session,
		sent:
			explain !== undefined &&
			(await explained(host, person, session, { passage: explain, language: row.language }, ctx)),
	};
}

/** Makes the session of a chat about post `row`, its instructions in it; none is left behind when those fail. */
async function newChat(
	workspace: WorkspaceId,
	row: PostRow,
	{ model, texts }: { readonly model: ModelChoice | undefined; readonly texts: Texts },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WorkspaceId> {
	const { session, undo } = await makeSession(
		workspace,
		textsIn(texts).chatName(shownTitle(row.title)),
		{ model, shared: false, refusal: messages.message("noChat") },
		ctx,
	);
	try {
		const make = withTicks(await ctx.get(Workspace, { workspace: session }), "make");
		if (make === undefined) throw forbidden("blogs: the person may make nothing in their new session");
		await make.makeThing(
			{
				kind: InstructionsKind.name,
				name: textsIn(texts).chatInstructions,
				input: { text: chatInstructions(row) },
			},
			ctx,
		);
		return session;
	} catch (error) {
		await undo().catch((failed: unknown) => reportError("blogs: archiving a chat that wasn't set up", failed, ctx));
		throw error;
	}
}

/** Sends the request to explain `passage`; `false`, reported, when it couldn't be placed: the chat is open all the same. */
async function explained(
	host: Pick<ServerRuntime["host"], "root">,
	person: Person,
	session: WorkspaceId,
	{ passage, language }: { readonly passage: Passage; readonly language: string },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	try {
		const entry = { of: PassageEntry, data: passage };
		await sendAs(host, person, session, { text: explainRequest(passage, languageName(language, "en")), entry }, ctx);
		return true;
	} catch (error) {
		reportError("blogs: a passage to explain", error, ctx);
		return false;
	}
}
