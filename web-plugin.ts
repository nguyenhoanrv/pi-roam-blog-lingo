// The maker of the plugin's names on the page: its page slots.

import { int, oneOf } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { blogsPlugin } from "./plugin.ts";
import type { Picked } from "./shelves.ts";

const blogsWeb = plugin(blogsPlugin.name);

/** What the reader looks for in the library, kept while the page lives, so Back finds the list as it was. */
export type Filters = {
	readonly query: string;
	readonly tag: string | null;
	readonly unread: boolean;
	readonly topic: Picked | null;
};

export const NO_FILTERS: Filters = { query: "", tag: null, unread: false, topic: null };

/** How the front page stands: by topic, or by the month posts were published. */
export type Layout = "topic" | "date";

/** The layout the reader chose: kept per person and device. */
export const LibraryLayout = blogsWeb.pageSlot<Layout>("layout", {
	initial: "topic",
	stored: { version: 1, schema: oneOf("topic", "date") },
});

export const LibraryFilters = blogsWeb.pageSlot<Filters>("filters", { initial: NO_FILTERS });

/** How wide the reader made the chat beside a post, in pixels: kept per person and device. */
export const ChatWidth = blogsWeb.pageSlot<number>("chat-width", {
	initial: 400,
	stored: { version: 1, schema: int() },
});
