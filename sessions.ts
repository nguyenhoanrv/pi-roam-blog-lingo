// Sessions made and written to for a person, with that person's own rights: a session is made through their own
// `Workspace` (refused where they may make none), and an input is theirs only while they may send to its agent. Who
// they are is the call's principal, never an argument.
import {
	type Ctx,
	type Entry,
	forbidden,
	type JsonValue,
	type MessageData,
	mayMake,
	type PiRoamPrincipal,
	sessionOf,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { callerKey, type ServerRuntime, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";

/** A person as a call's principal. */
export type Person = Extract<PiRoamPrincipal, { readonly kind: "person" }>;

/** Makes a session named `name` in `workspace` as the caller; `undo` archives it again (a set-up that failed). */
export async function makeSession(
	workspace: WorkspaceId,
	name: string,
	{
		model,
		shared,
		refusal,
	}: {
		readonly model?: ModelChoice | undefined;
		readonly shared?: false;
		/** What a person who may make none there reads. */
		readonly refusal: MessageData;
	},
	ctx: Ctx<PiRoamPrincipal>,
): Promise<{ readonly session: WorkspaceId; readonly undo: () => Promise<unknown> }> {
	const place = await ctx.get(Workspace, { workspace });
	const make = withTicks(place, "make");
	const present = withTicks(place, "present");
	if (make === undefined || present === undefined || !mayMake(present.makes.value, SessionWorkspace))
		throw forbidden("blogs: the person may make no session here", { message: refusal });
	const input = { ...(model === undefined ? {} : { model }), ...(shared === undefined ? {} : { shared }) };
	const { workspace: session } = await make.makeWorkspace(
		{ kind: SessionWorkspace.name, name: name.slice(0, 200), input },
		ctx,
	);
	return {
		session,
		undo: async () => withTicks(place, "move")?.archiveWorkspace({ workspace: session, archived: true }, ctx),
	};
}

/** Whether `person` may read session `session` and send to its agent now: no for one archived, deleted or withdrawn. */
export async function mayWrite(person: Person, session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const access = await ctx.get(SessionAccess, { session: sessionOf(session), callerKey: callerKey(person) });
	try {
		const answer = await until(access.answer, (now) => now !== undefined, ctx);
		return answer?.ticks.includes("send") === true && answer.ticks.includes("read");
	} finally {
		access.release();
	}
}

/** Places `text` in session `session` as `person`'s message, drawn by `entry` when given. */
export async function sendAs<D extends JsonValue>(
	host: Pick<ServerRuntime["host"], "root">,
	person: Person,
	session: WorkspaceId,
	{ text, entry }: { readonly text: string; readonly entry?: { readonly of: Entry<D>; readonly data: D } },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	if (!(await mayWrite(person, session, ctx))) throw forbidden("blogs: the person may not send to this session");
	await host.root(
		async (root) =>
			(await root.get(SessionControl, { session: sessionOf(session) })).send(
				{
					text,
					author: { kind: "person", person: person.person, name: person.name },
					requestId: uuidv7(),
					whenBusy: "followUp",
					...(entry === undefined ? {} : { entry: { kind: entry.of.kind, data: entry.data } }),
				},
				root,
			),
		ctx,
	);
}
