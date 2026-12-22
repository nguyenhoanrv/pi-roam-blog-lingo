// Work done one at a time per key, on this server.
import { awaitWithContext, type Ctx, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";

/** The work under way, by key: each waits for the one before. */
export type Turns = Map<string, Promise<void>>;

/** Runs `work` once every earlier work under `key` ended, however it ended. */
export async function inTurn<T>(
	turns: Turns,
	key: string,
	work: () => Promise<T>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<T> {
	const before = turns.get(key) ?? Promise.resolve();
	const { promise, resolve } = Promise.withResolvers<void>();
	const mine = before.then(() => promise);
	turns.set(key, mine);
	try {
		await awaitWithContext(before, ctx);
		return await work();
	} finally {
		resolve();
		if (turns.get(key) === mine) turns.delete(key);
	}
}
