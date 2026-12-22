// The one place a person's chats live in, so they fill no list of sessions: made for them at their first chat, beside
// the library, Private, and kept by its id, so a rename loses nothing. One archived, deleted or withdrawn is replaced.
//
// The place is made by the server in the person's name (no one is offered to make one by hand), so their right is asked
// here: who may make a session where the library is open gets one. A chat moves only through the person's own
// `Workspace`, which refuses it as it would refuse them.
import {
	type Ctx,
	forbidden,
	isChordError,
	mayMake,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { callerKey, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ChatsPlace, type LibraryId } from "./contract.ts";
import type { Texts } from "./languages.ts";
import { messages, textsIn } from "./messages.ts";
import type { Person } from "./sessions.ts";
import type { LibraryStore } from "./store.ts";
import { inTurn, type Turns } from "./turns.ts";

/** `person`'s chats place, made in `workspace` when they have none they can still use; refused as a chat there is. */
export function chatsPlace(
	{
		workspace,
		library,
		store,
		turns,
		texts,
	}: {
		readonly workspace: WorkspaceId;
		readonly library: LibraryId;
		readonly store: Reference<typeof LibraryStore>;
		readonly turns: Turns;
		readonly texts: Texts;
	},
	person: Person,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WorkspaceId> {
	const key = { library, reader: callerKey(person) };
	// A turn of its own: two posts' first chats at once wait here, each in its own post's turn.
	return inTurn(
		turns,
		JSON.stringify([library, key.reader]),
		async () => {
			const things = await ctx.get(Things, {});
			const kept = (await store.placeOf(key, ctx)).place;
			if (kept !== null) {
				const answer = await things.answerOf({ workspace: kept, thing: kept, callerKey: key.reader }, ctx);
				if (answer?.ticks.includes("make") === true) return kept;
			}
			const here = withTicks(await ctx.get(Workspace, { workspace }), "present");
			if (here === undefined || !mayMake(here.makes.value, SessionWorkspace))
				throw forbidden("blogs: the person may make no session here", { message: messages.message("noChat") });
			const { workspace: place } = await makeWorkspace(
				things,
				ChatsPlace,
				{ workspace, name: textsIn(texts).chatsPlace, input: {}, by: { kind: "person", person: person.person } },
				ctx,
			);
			await store.keepPlace({ ...key, place }, ctx);
			return place;
		},
		ctx,
	);
}

/**
 * Moves chat `session` from `workspace`, where an earlier version made it, into its reader's chats place, as them.
 * `false`: it is somewhere else by now, or they may not move it: it stays and works where it is.
 */
export async function movedIn(
	workspace: WorkspaceId,
	session: WorkspaceId,
	place: () => Promise<WorkspaceId>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	try {
		const info = withTicks(await ctx.get(Workspace, { workspace: session }), "present")?.info.value;
		if (info === undefined || info.parent !== workspace) return false;
		const move = withTicks(await ctx.get(Workspace, { workspace }), "move");
		if (move === undefined || withTicks(await ctx.get(Workspace, { workspace: session }), "share") === undefined)
			return false;
		await move.moveWorkspace({ workspace: session, to: await place() }, ctx);
		return true;
	} catch (error) {
		// Refused: theirs to know only by where the chat stays. Anything else is reported; the chat opens all the same.
		if (!isChordError(error, "forbidden") && !isChordError(error, "invalid"))
			reportError("blogs: a chat moved to its place", error, ctx);
		return false;
	}
}
