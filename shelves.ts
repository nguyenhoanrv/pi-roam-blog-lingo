// How the front page arranges posts: their order, what stands under a topic, the months, the minutes a text takes. Pure.
import type { PostId, PostRow, TopicId, TopicRow } from "./contract.ts";
import { originalsOf } from "./own.ts";

/** Words a reader takes in a minute: a common pace for English, and for Vietnamese, written syllable by syllable. */
const WORDS_A_MINUTE = 230;

/** The minutes a text of `words` words takes, at least one. */
export function minutesOf(words: number): number {
	return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}

/** `posts`, the newest translated first; of one day, the newest saved first. */
export function newestFirst(posts: readonly PostRow[]): readonly PostRow[] {
	return [...posts].sort((a, b) => {
		const [x, y] = [a.translatedAt, b.translatedAt];
		return x === y ? b.savedAt - a.savedAt : x < y ? 1 : -1;
	});
}

/** Topics as people see them: those a person placed first, as they stand; the others after, the most posts first. */
export function inOrder(topics: readonly TopicRow[], posts: readonly PostRow[]): readonly TopicRow[] {
	const counts = new Map<string, number>();
	for (const { topic } of posts) counts.set(topic, (counts.get(topic) ?? 0) + 1);
	const rest = topics.filter(({ placed }) => !placed);
	// Ids are made in time's order: of two as large, the older one first.
	rest.sort((a, b) => (counts.get(b.topic) ?? 0) - (counts.get(a.topic) ?? 0) || (a.topic < b.topic ? -1 : 1));
	return [...topics.filter(({ placed }) => placed), ...rest];
}

/** The largest topic shown without a large first post. */
const SMALL = 2;

/** Runs of small topics, which share rows, and each larger one alone, in their order. */
export function bySize<Topic extends { readonly items: readonly unknown[] }>(
	topics: readonly Topic[],
): readonly { readonly small: boolean; readonly topics: readonly Topic[] }[] {
	const runs: { readonly small: boolean; readonly topics: Topic[] }[] = [];
	for (const topic of topics) {
		const small = topic.items.length <= SMALL;
		const last = runs.at(-1);
		if (small && last?.small === true) last.topics.push(topic);
		else runs.push({ small, topics: [topic] });
	}
	return runs;
}

/** The next post under `row`'s topic that isn't in `read`: the one after it, the newest first, then from the start. */
export function nextUnread(row: PostRow, posts: readonly PostRow[], read: ReadonlySet<PostId>): PostRow | undefined {
	if (row.topic === "") return undefined;
	// One original read in another language is no post to read next; the reader stays in the one they read.
	const shelf = newestFirst(posts.filter(({ topic, language }) => topic === row.topic && language === row.language));
	const at = shelf.findIndex(({ post }) => post === row.post);
	return [...shelf.slice(at + 1), ...shelf.slice(0, Math.max(at, 0))].find(({ post }) => !read.has(post));
}

/** The other translations of `row`'s original, one per language. */
export function inOtherLanguages(row: PostRow, posts: readonly PostRow[]): readonly PostRow[] {
	const own = new Set(originalsOf(row));
	return posts.filter(
		(one) =>
			one.post !== row.post && one.language !== row.language && originalsOf(one).some((address) => own.has(address)),
	);
}

/** A topic as the page picks it: its id, or `none` for the posts under none. */
export type Picked = TopicId | "none";

/** The topic `row` stands under, among `topics`. */
export function topicOf(row: PostRow, topics: readonly TopicRow[]): TopicRow | undefined {
	return topics.find(({ topic }) => topic === row.topic);
}

/** Whether `row` stands under `picked`. */
export function isUnder(row: PostRow, picked: Picked, topics: readonly TopicRow[]): boolean {
	return picked === "none" ? topicOf(row, topics) === undefined : row.topic === picked;
}

/** `posts` by the month they were translated, in their order; `month` is `YYYY-MM`. */
export function byMonth<Item extends { readonly row: PostRow }>(
	posts: readonly Item[],
): readonly { readonly month: string; readonly posts: readonly Item[] }[] {
	const months = new Map<string, Item[]>();
	for (const item of posts) {
		const month = item.row.translatedAt.slice(0, 7);
		const there = months.get(month);
		if (there === undefined) months.set(month, [item]);
		else there.push(item);
	}
	return [...months]
		.map(([month, posts]) => ({ month, posts }))
		.sort((a, b) => (a.month === b.month ? 0 : a.month < b.month ? 1 : -1));
}

/** The tags of `posts` with how many have each, the most used first. */
export function tagsIn(posts: readonly PostRow[]): readonly { readonly tag: string; readonly count: number }[] {
	const uses = new Map<string, number>();
	for (const { tags } of posts) for (const tag of tags) uses.set(tag, (uses.get(tag) ?? 0) + 1);
	return [...uses]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "vi"));
}
