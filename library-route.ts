// The library view's piece of the address: nothing (the list), or a post's id (that post read).
import type { RouteShape } from "@earendil-works/pi-roam/v1/web";
import type { PostId } from "./contract.ts";

export const LibraryRoute: RouteShape<PostId | null> = {
	parse: (segments) => {
		if (segments.length === 0) return { value: null, inner: [] };
		// Anything may be typed here: an id no post has reads as a post that is gone.
		return segments.length === 1 ? { value: segments[0] as PostId, inner: [] } : undefined;
	},
	format: (post) => (post === null ? [] : [post]),
};
