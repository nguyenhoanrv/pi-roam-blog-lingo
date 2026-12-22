// Which posts are the same: by the original's address, else the Claude Doc's, else the folder they came from.
import { addressKey } from "./own.ts";

/** What identifies a post; `""` where there is none. The original may stand at more than one address (a cross-post). */
export type Identity = {
	readonly sourceUrl: string;
	readonly alternateUrls: readonly string[];
	readonly docUrl: string;
	readonly folder: string;
};

/** An identity as two compare. */
export type IdentityKeys = {
	/** The original's addresses, each once. */
	readonly addresses: readonly string[];
	readonly docKey: string;
	readonly folder: string;
};

export function keysOf({ sourceUrl, alternateUrls, docUrl, folder }: Identity): IdentityKeys {
	const addresses = [...new Set([sourceUrl, ...alternateUrls].map(addressKey))].filter((key) => key !== "");
	return { addresses, docKey: addressKey(docUrl), folder };
}

/**
 * Whether two posts that agree on one part of their identity are different posts all the same: they name two
 * originals, or, with no original on one side, two Claude Docs (a folder used again for another post).
 */
export function conflicts(a: IdentityKeys, b: IdentityKeys): boolean {
	if (a.addresses.length > 0 && b.addresses.length > 0) return !shareAddress(a, b);
	return a.docKey !== "" && b.docKey !== "" && a.docKey !== b.docKey;
}

function shareAddress(a: IdentityKeys, b: IdentityKeys): boolean {
	return a.addresses.some((address) => b.addresses.includes(address));
}

/** Whether `a` and `b` identify one post. */
export function samePost(a: IdentityKeys, b: IdentityKeys): boolean {
	const agree =
		shareAddress(a, b) || (a.docKey !== "" && a.docKey === b.docKey) || (a.folder !== "" && a.folder === b.folder);
	return agree && !conflicts(a, b);
}
