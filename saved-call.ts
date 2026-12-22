// What a transcript knows of a call of the `save` tool: what the tool keeps for its card, read back by the card. Pure.
import type { JsonObject, JsonValue } from "@earendil-works/pi-roam/v1";
import type { PostId, Saved } from "./contract.ts";

/** A save's answer as its card needs it, `{}` for none: a failed call's. */
export function savedCall(answer: JsonValue | undefined): JsonObject {
	const { status, post } = fieldsOf(answer);
	return typeof status === "string" && typeof post === "string" ? { status, post } : {};
}

/** A post a call saved: `post` is `undefined` for a call from before 0.6.0, whose post is known by its original's address. */
export type SavedCall = {
	readonly status: Saved["status"];
	readonly post: PostId | undefined;
	readonly address: string;
	readonly title: string;
};

/**
 * What `call` saved: from its details while its script runs, then from its subject; else from its arguments. Stored
 * data, checked here.
 */
export function savedBy(call: {
	readonly details?: JsonValue;
	readonly subject?: JsonObject | null;
	readonly args: { readonly kind: "object"; readonly value: JsonObject } | { readonly kind: "cut" };
}): SavedCall {
	const args = call.args.kind === "object" ? call.args.value : {};
	const kept = { ...savedCall(call.subject ?? undefined), ...savedCall(call.details) };
	const text = (value: JsonValue | undefined) => (typeof value === "string" ? value : "");
	return {
		status: kept.status === "exists" || kept.status === "updated" ? kept.status : "saved",
		post: text(kept.post) === "" ? undefined : (kept.post as PostId), // the tool's own answer, kept
		address: text(args.source_url),
		title: text(call.subject?.title) || text(args.title),
	};
}

function fieldsOf(value: JsonValue | undefined): JsonObject {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
}
