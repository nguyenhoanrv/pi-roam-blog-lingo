// The model a translation starts on, before the person picks one: the one they chose last, while it is offered still.
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";

/**
 * `last`, the person's last choice, while `offered` has it; else `usual`, what a new session gets there. `gone`: `last`
 * is offered no more, which the person is told.
 */
export function modelToStart(
	last: ModelChoice | null,
	offered: readonly ProviderRows[],
	usual: ModelChoice | null,
): { readonly model: ModelChoice | null; readonly gone: boolean } {
	if (last === null) return { model: usual, gone: false };
	const there = offered.some(
		({ provider, models }) => provider === last.provider && models.some(({ model }) => model === last.model),
	);
	return there ? { model: last, gone: false } : { model: usual, gone: true };
}
