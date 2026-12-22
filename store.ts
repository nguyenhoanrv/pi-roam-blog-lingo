// The library's rows: a post's facts, its text (with the words a search reads), its pictures in base64 and each
// reader's marks. In Pi's own store, so a backup holds them and one save is one commit; `exporting.ts` writes them out
// as Markdown folders. Checks no caller: the things layer admits them.
import {
	and,
	arr,
	bool,
	CallerKey,
	EpochMs,
	epochNow,
	eq,
	evolveTable,
	type FacetHost,
	int,
	invalid,
	json,
	method,
	nul,
	obj,
	oneOf,
	opt,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	type Tx,
	union,
	uuidv7,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { FactsChange, LibraryId, Missing, PostId, PostLength, PostRow, TopicId, TopicRow } from "./contract.ts";
import { dayAt } from "./dates.ts";
import { conflicts, type Identity, keysOf } from "./identity.ts";
import { imagesIn, plainText } from "./markdown.ts";
import { messages } from "./messages.ts";
import { addressKey, imageAddress, oneLine, siteOf, topicKey } from "./own.ts";
import { blogsPlugin } from "./plugin.ts";
import { tagsOf } from "./reading.ts";
import { folded, lowered, placeIn, searchWords, wordsIn } from "./words.ts";

const Image = obj({ path: str(), mime: str(), base64: str() });
const Cover = obj({ mime: str(), base64: str() });
/** What a library is set to; `texts`: what a person who chose none reads the plugin in (`KnownTexts`). */
const SettingsRow = obj({ language: str(), notes: str(), folder: str(), texts: str() });

/** The folder an import offers in a new library. */
export const DEFAULT_FOLDER = "~/Documents/blogs";

/** What identifies a post: the original's address, its Claude Doc's, its folder; `""` where there is none. */
const IdentityFields = { sourceUrl: str(), alternateUrls: arr(str()), docUrl: str(), folder: str() };

export const LibraryStore = blogsPlugin.local("store", {
	// 2: the chats. 3: their place. 4: topics, summaries, covers. 5: languages. 6: the day a post was translated.
	version: 6,
	params: {},
	members: {
		posts: queries(PostRow, { ofLibrary: obj({ library: LibraryId }) }),
		topics: queries(TopicRow, { ofLibrary: obj({ library: LibraryId }) }),
		lengths: queries(PostLength, { ofLibrary: obj({ library: LibraryId }) }),
		reads: queries(obj({ post: PostId }), { of: obj({ library: LibraryId, reader: CallerKey }) }),
		/** What each library is set to. */
		settings: queries(SettingsRow, { ofLibrary: obj({ library: LibraryId }), all: obj({}) }),
		/** Changes what a library is set to; what is left out stays. */
		changeSettings: method(obj({ library: LibraryId, language: opt(str()), notes: opt(str()) })),
		/** The language of a library's new posts: the one chosen, else `first`. */
		languageOf: method(obj({ library: LibraryId, first: str() }), obj({ language: str() })),
		/**
		 * The post that is the same as one of this identity in `language`, with its fingerprint and shelf; `null` for a new
		 * one. `language` `""`: one that says none
		 * (`matching` says which post that is); with `any`, whichever there is, the library's language first.
		 */
		match: method(
			obj({ library: LibraryId, language: str(), hash: str(), any: bool(), ...IdentityFields }),
			union([obj({ post: PostId, hash: str(), topic: str(), summary: str(), translatedAt: str() }), nul()]),
		),
		/** Writes a post: a new one, or with `replace` over the one of its identity, whose tags and marks stay. */
		save: method(
			obj({
				library: LibraryId,
				...IdentityFields,
				title: str(),
				author: str(),
				publishedAt: str(),
				/** `""`: the known post's, else today. */
				translatedAt: str(),
				tags: arr(str()),
				/** A topic's name: made when there is none of it; `""` leaves the post where it is. */
				topic: str(),
				summary: str(),
				markdown: str(),
				images: arr(Image),
				missing: arr(Missing),
				hash: str(),
				/** The text's; `""`: it says none, and is in the known post's, else in the library's, else in `first`. */
				language: str(),
				first: str(),
				replace: bool(),
			}),
			obj({ status: oneOf("saved", "updated", "exists"), post: PostId, topic: str(), newTopic: bool() }),
		),
		text: method(obj({ library: LibraryId, post: PostId }), obj({ row: PostRow, markdown: str() })),
		image: method(obj({ library: LibraryId, post: PostId, path: str() }), obj({ mime: str(), base64: str() })),
		images: method(obj({ library: LibraryId, post: PostId }), arr(Image)),
		/** The small picture kept of a post, else the path of the one to make it from (see the kind's `readCover`). */
		cover: method(
			obj({ library: LibraryId, post: PostId }),
			obj({ cover: union([Cover, nul()]), from: union([str(), nul()]), updatedAt: EpochMs }),
		),
		/** Keeps a cover of the post as it was at `updatedAt`; one saved anew since keeps none. */
		keepCover: method(obj({ library: LibraryId, post: PostId, updatedAt: EpochMs, cover: union([Cover, nul()]) })),
		changeFacts: method(obj({ library: LibraryId, changes: arr(FactsChange) }), obj({ newTopics: arr(str()) })),
		addTopic: method(obj({ library: LibraryId, name: str() }), obj({ topic: TopicId, made: bool() })),
		renameTopic: method(obj({ library: LibraryId, topic: TopicId, name: str() })),
		/** Places the topics so; those not named have no place of their own any more. */
		orderTopics: method(obj({ library: LibraryId, topics: arr(TopicId) })),
		/** Removes a topic, its posts under `into` from then on, or under none. */
		removeTopic: method(obj({ library: LibraryId, topic: TopicId, into: union([TopicId, nul()]) })),
		search: method(obj({ library: LibraryId, query: str() }), arr(obj({ post: PostId, snippet: str() }))),
		/** The session of `reader`'s chat about a post; `null` while they have none. */
		chatOf: method(
			obj({ library: LibraryId, reader: CallerKey, post: PostId }),
			obj({ session: union([WorkspaceId, nul()]), placed: bool() }),
		),
		/** The place of `reader`'s chats; `null` while they have none. */
		placeOf: method(obj({ library: LibraryId, reader: CallerKey }), obj({ place: union([WorkspaceId, nul()]) })),
		keepPlace: method(obj({ library: LibraryId, reader: CallerKey, place: WorkspaceId })),
		/** Notes that a chat was put in its place once: where the person moves it afterwards is theirs. */
		chatPlaced: method(obj({ library: LibraryId, reader: CallerKey, post: PostId })),
		/** Keeps `session` as `reader`'s chat about a post, in place of the one they had. */
		keepChat: method(obj({ library: LibraryId, reader: CallerKey, post: PostId, session: WorkspaceId })),
		mark: method(obj({ library: LibraryId, reader: CallerKey, post: PostId, read: bool() })),
		changeTags: method(
			obj({ library: LibraryId, post: PostId, add: arr(str()), remove: arr(str()) }),
			obj({ tags: arr(str()) }),
		),
		remove: method(obj({ library: LibraryId, post: PostId })),
		/** Removes everything of a library. Safe to repeat. */
		drop: method(obj({ library: LibraryId })),
	},
});

/** One row per post. The other indexes: a post by each part of its identity. As 0.1.0 made it: never changed. */
const PostsV1 = blogsPlugin.table("posts", {
	version: 1,
	columns: {
		library: LibraryId,
		post: PostId,
		title: str(),
		author: str(),
		sourceUrl: str(),
		alternateUrls: json(arr(str()), { version: 1 }),
		/** The original's addresses as they compare (`Addresses` finds the post by one). */
		addresses: json(arr(str()), { version: 1 }),
		docUrl: str(),
		docKey: str(),
		folder: str(),
		publishedAt: str(),
		tags: json(arr(str()), { version: 1 }),
		images: int(),
		missing: json(arr(Missing), { version: 1 }),
		hash: str(),
		savedAt: EpochMs,
		updatedAt: EpochMs,
	},
	key: ["library", "post"],
	indexes: {
		by_saved: ["library", "savedAt"],
		by_doc: ["library", "docKey"],
		by_folder: ["library", "folder"],
	},
});

/** 0.3.0: where a post stands and what it says; `coverless`: a page couldn't draw its picture. */
const PostsV2 = evolveTable(PostsV1, (t) =>
	t
		.add("topic", str({ default: "" }))
		.add("summary", str({ default: "" }))
		.add("coverless", bool({ default: false })),
);

/** 0.5.0: the language its text is in. Until then every post was a translation into Vietnamese. */
const PostsV3 = evolveTable(PostsV2, (t) => t.add("language", str({ default: "vi" })));

/** 0.6.0: the day it was translated; of a post from before, the day it was saved. */
const Posts = evolveTable(PostsV3, (t) =>
	t.add("translatedAt", str({ default: "" })).rows((row) => ({ translatedAt: dayAt(row.savedAt) })),
);

/** One row per library: what it is set to; none before its first post. New in 0.5.0. */
const SettingsTable = blogsPlugin.table("settings", {
	version: 1,
	columns: { library: LibraryId, language: str(), notes: str(), folder: str(), texts: str() },
	key: ["library"],
});

/** One row per topic: its name, what two names of it share, its place where a person gave it one, else 0. New in 0.3.0. */
const TopicsV1 = blogsPlugin.table("topics", {
	version: 1,
	columns: { library: LibraryId, topic: TopicId, name: str(), nameKey: str(), place: int() },
	key: ["library", "topic"],
	indexes: { by_place: ["library", "place"], by_name: ["library", "nameKey"] },
});

/** 0.5.0: names compared as searches now fold them. */
const Topics = evolveTable(TopicsV1, (t) => t.rows((row) => ({ nameKey: topicKey(row.name) })));

/** One row per post a cover was made of: the small picture. New in 0.3.0. */
const Covers = blogsPlugin.table("covers", {
	version: 1,
	columns: { library: LibraryId, post: PostId, mime: str(), base64: str() },
	key: ["library", "post"],
});

/**
 * One row per address of an original: the post kept of it. Written until 0.5.0, when a post of an original was the only
 * one; read since for the posts kept then (`Originals`).
 */
const Addresses = blogsPlugin.table("addresses", {
	version: 1,
	columns: { library: LibraryId, address: str(), post: PostId },
	key: ["library", "address"],
	indexes: { by_post: ["library", "post"] },
});

/** One row per address of an original and language: the post kept of it in that language. New in 0.5.0. */
const Originals = blogsPlugin.table("originals", {
	version: 1,
	columns: { library: LibraryId, address: str(), language: str(), post: PostId },
	key: ["library", "address", "language"],
	indexes: { by_post: ["library", "post"] },
});

/**
 * One row per post: its Markdown, its plain words, and those lower-cased without diacritics, place for place. As 0.1.0
 * made it: never changed.
 */
const TextsV1 = blogsPlugin.table("texts", {
	version: 1,
	columns: { library: LibraryId, post: PostId, markdown: str(), plain: str(), folded: str() },
	key: ["library", "post"],
});

/** 0.3.0: how many words it has. */
const TextsV2 = evolveTable(TextsV1, (t) =>
	t.add("words", int({ default: 0 })).rows((row) => ({ words: wordsIn(row.plain) })),
);

/** 0.5.0: folded and counted for every script (`words.ts`); a place in `folded` is no longer one in `plain`. */
const Texts = evolveTable(TextsV2, (t) => t.rows((row) => ({ folded: folded(row.plain), words: wordsIn(row.plain) })));

/** One row per picture, by its normalised path in the post. */
const Images = blogsPlugin.table("images", {
	version: 1,
	columns: { library: LibraryId, post: PostId, path: str(), mime: str(), base64: str() },
	key: ["library", "post", "path"],
});

/** One row per post a reader marked as read. */
const Reads = blogsPlugin.table("reads", {
	version: 1,
	columns: { library: LibraryId, reader: CallerKey, post: PostId, at: EpochMs },
	key: ["library", "reader", "post"],
	indexes: { by_post: ["library", "post"] },
});

/** One row per reader and post they chat about: the session of that chat. As 0.2.0 made it: never changed. */
const ChatsV1 = blogsPlugin.table("chats", {
	version: 1,
	columns: { library: LibraryId, reader: CallerKey, post: PostId, session: WorkspaceId, at: EpochMs },
	key: ["library", "reader", "post"],
	indexes: { by_post: ["library", "post"] },
});

/** 0.2.1: whether the chat was put in its reader's chats place (one 0.2.0 made wasn't). */
const Chats = evolveTable(ChatsV1, (t) => t.add("placed", bool({ default: false })));

/** One row per reader: the place their chats live in. New in 0.2.1. */
const ChatPlaces = blogsPlugin.table("chat-places", {
	version: 1,
	columns: { library: LibraryId, reader: CallerKey, place: WorkspaceId },
	key: ["library", "reader"],
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(LibraryStore, (_params, self) => {
		const posts = self.table(Posts);
		const addresses = self.table(Addresses);
		const texts = self.table(Texts);
		const images = self.table(Images);
		const topics = self.table(Topics);
		const originals = self.table(Originals);
		const settings = self.table(SettingsTable);
		const covers = self.table(Covers);
		const reads = self.table(Reads);
		const chats = self.table(Chats);
		const places = self.table(ChatPlaces);
		/** The post of `identity`: by the original's address, else the doc's, else the folder (see `conflicts`). */
		const matching = async (
			tx: Tx,
			library: LibraryId,
			{ language, hash, any = false }: { readonly language: string; readonly hash: string; readonly any?: boolean },
			identity: Identity,
		) => {
			const keys = keysOf(identity);
			// One that says no language is the post in the library's, else the one that came from the very same folder or
			// is the same to the letter: the library may have been set to another language since.
			const wanted = language === "" ? (await tx.get(settings, { library }))?.language : language;
			const ofLanguage = <Row extends { language: string; hash: string; folder: string }>(rows: readonly Row[]) =>
				rows.find((row) => row.language === wanted) ??
				(language === ""
					? rows.find((row) => any || row.hash === hash || (row.folder !== "" && row.folder === keys.folder))
					: undefined);
			for (const address of keys.addresses) {
				const same = ofLanguage(await postsAt(tx, library, address));
				if (same !== undefined) return same;
			}
			const by = [
				[keys.docKey, query(Posts).where((row) => and(eq(row.library, library), eq(row.docKey, keys.docKey)))],
				[keys.folder, query(Posts).where((row) => and(eq(row.library, library), eq(row.folder, keys.folder)))],
			] as const;
			for (const [key, asked] of by) {
				if (key === "") continue;
				const { items } = await tx.page(posts, asked, 20);
				const same = ofLanguage(items.filter((row) => !conflicts(keys, row)));
				if (same !== undefined) return same;
			}
			return undefined;
		};
		/** The posts kept of the original at `address`, one per language. */
		const postsAt = async (tx: Tx, library: LibraryId, address: string) => {
			const found = new Set<PostId>();
			const asked = query(Originals).where((row) => and(eq(row.library, library), eq(row.address, address)));
			for await (const { post } of tx.rows(originals, asked)) found.add(post);
			const before = await tx.get(addresses, { library, address });
			if (before !== undefined) found.add(before.post);
			const rows = [];
			for (const post of found) {
				const row = await tx.get(posts, { library, post });
				if (row !== undefined) rows.push(row);
			}
			return rows;
		};
		/**
		 * What `library` is set to, written down with its first post, whose language is `first`. One with posts and nothing
		 * written down is from before 0.5.0: its posts, its people and its import folder go on as they were.
		 */
		const settled = async (tx: Tx, library: LibraryId, first: string) => {
			const there = await tx.get(settings, { library });
			if (there !== undefined) return there;
			const { items } = await tx.page(
				posts,
				query(Posts).where((row) => eq(row.library, library)),
				1,
			);
			const row =
				items.length > 0
					? { library, language: "vi", notes: "", folder: DEFAULT_FOLDER, texts: "vi" }
					: { library, language: first, notes: "", folder: DEFAULT_FOLDER, texts: "" };
			tx.put(settings, row);
			return row;
		};
		self.onLive(async (ctx) => {
			await self.tx(async (tx) => {
				const libraries = new Set<LibraryId>();
				for await (const { library } of tx.rows(posts, query(Posts))) libraries.add(library);
				for (const library of libraries) await settled(tx, library, "");
			}, ctx);
		});
		const mustHave = async (tx: Tx, library: LibraryId, post: PostId) => {
			const row = await tx.get(posts, { library, post });
			if (row === undefined) throw noPost(post);
			return row;
		};
		/** A library's topics. */
		const topicsOf = async (tx: Tx, library: LibraryId) => {
			const found: { topic: TopicId; name: string; nameKey: string; place: number }[] = [];
			// The key's prefix.
			const asked = query(Topics).where((row) => eq(row.library, library));
			for await (const row of tx.rows(topics, asked)) found.push(row);
			return found;
		};
		/** Finds topics by name, and makes one of a name nothing has; they see one another's. */
		const topicNamer = async (tx: Tx, library: LibraryId) => {
			const known = await topicsOf(tx, library);
			return (written: string) => {
				const name = oneLine(written);
				const nameKey = topicKey(name);
				const there = known.find((row) => row.nameKey === nameKey);
				if (there !== undefined) return { topic: there.topic, name: there.name, made: false };
				const topic = uuidv7() as TopicId; // the one place a topic's id is made
				const row = { topic, name, nameKey, place: 0 };
				known.push(row);
				tx.put(topics, { library, ...row });
				return { topic, name, made: true };
			};
		};
		const mustHaveTopic = async (tx: Tx, library: LibraryId, topic: TopicId) => {
			const row = await tx.get(topics, { library, topic });
			if (row === undefined)
				throw invalid("args", `blogs: no topic ${topic} in this library`, { message: messages.message("noTopic") });
			return row;
		};
		const nameOf = async (tx: Tx, library: LibraryId, topic: string) =>
			topic === "" ? "" : ((await tx.get(topics, { library, topic: topic as TopicId }))?.name ?? "");
		return {
			posts: self.queries(
				posts,
				{
					map: rowOf,
				},
				{
					// Index `by_saved`, backwards.
					ofLibrary: ({ library }: { library: LibraryId }) =>
						query(Posts)
							.where((row) => eq(row.library, library))
							.orderBy((row) => row.savedAt, "desc"),
				},
			),
			topics: self.queries(
				topics,
				{
					map: ({ topic, name, place }) => ({ topic, name, placed: place > 0 }),
					reads: ["topic", "name", "place"],
				},
				{
					// Index `by_place`.
					ofLibrary: ({ library }: { library: LibraryId }) =>
						query(Topics)
							.where((row) => eq(row.library, library))
							.orderBy((row) => row.place, "asc"),
				},
			),
			lengths: self.queries(
				texts,
				{ map: ({ post, words }) => ({ post, words }), reads: ["post", "words"] },
				{
					// The key's prefix.
					ofLibrary: ({ library }: { library: LibraryId }) =>
						query(Texts).where((row) => eq(row.library, library)),
				},
			),
			reads: self.queries(
				reads,
				{ map: ({ post }) => ({ post }), reads: ["post"] },
				{
					// The key's prefix.
					of: ({ library, reader }: { library: LibraryId; reader: CallerKey }) =>
						query(Reads).where((row) => and(eq(row.library, library), eq(row.reader, reader))),
				},
			),
			settings: self.queries(
				settings,
				{
					map: ({ language, notes, folder, texts }) => ({ language, notes, folder, texts }),
				},
				{
					// The key.
					ofLibrary: ({ library }: { library: LibraryId }) =>
						query(SettingsTable).where((row) => eq(row.library, library)),
					// One row per library: a Pi has one.
					all: (_all: object) => query(SettingsTable),
				},
			),
			changeSettings: ({ library, language, notes }, ctx) =>
				self.tx(async (tx) => {
					const now = await settled(tx, library, "");
					tx.put(settings, {
						...now,
						...(language === undefined ? {} : { language }),
						...(notes === undefined ? {} : { notes: notes.trim() }),
					});
					return null;
				}, ctx),
			languageOf: async ({ library, first }, ctx) => {
				const row = await settings.get({ library }, ctx);
				return { language: row === undefined || row.language === "" ? first : row.language };
			},
			match: ({ library, language, hash, any, ...identity }, ctx) =>
				self.tx(async (tx) => {
					const row = await matching(tx, library, { language, hash, any }, identity);
					if (row === undefined) return null;
					const { post, summary, translatedAt } = row;
					return { post, hash: row.hash, topic: await nameOf(tx, library, row.topic), summary, translatedAt };
				}, ctx),
			save: ({ library, replace, markdown, images: pictures, language: said, first, ...facts }, ctx) =>
				self.tx(async (tx) => {
					const set = await settled(tx, library, said || first);
					// A library set up before its first post, without a language.
					if (set.language === "") tx.update(settings, { library }, { language: said || first });
					// Matched again in the commit: two saves of one post at once make one post.
					const before = await matching(tx, library, { language: said, hash: facts.hash }, facts);
					const language = said || before?.language || set.language || first;
					if (before !== undefined && !replace) {
						const topic = await nameOf(tx, library, before.topic);
						return { status: "exists" as const, post: before.post, topic, newTopic: false };
					}
					const now = epochNow();
					const post = before?.post ?? (uuidv7() as PostId); // the one place a post's id is made
					// A fact the new version doesn't say stays as it was known.
					const known = <K extends "author" | "sourceUrl" | "docUrl" | "folder" | "publishedAt" | "summary">(
						name: K,
					) => (facts[name] === "" ? (before?.[name] ?? "") : facts[name]);
					const sourceUrl = known("sourceUrl");
					const identity = {
						sourceUrl,
						// An address known before stays one of the post's, so either still finds it.
						alternateUrls: otherAddresses(sourceUrl, [
							...facts.alternateUrls,
							...(before === undefined ? [] : [before.sourceUrl, ...before.alternateUrls]),
						]),
						docUrl: known("docUrl"),
						folder: known("folder"),
					};
					const topic =
						oneLine(facts.topic) === ""
							? { topic: before?.topic ?? "", name: await nameOf(tx, library, before?.topic ?? ""), made: false }
							: (await topicNamer(tx, library))(facts.topic);
					const row = {
						library,
						post,
						language,
						topic: topic.topic,
						summary: known("summary"),
						coverless: false,
						title: facts.title,
						author: known("author"),
						...identity,
						...storedKeys(identity),
						publishedAt: known("publishedAt"),
						translatedAt: facts.translatedAt || before?.translatedAt || dayAt(now),
						tags: tagsOf([...(before?.tags ?? []), ...facts.tags]),
						images: pictures.length,
						missing: facts.missing,
						hash: facts.hash,
						savedAt: before?.savedAt ?? now,
						updatedAt: now,
					};
					tx.deleteWhere(images, (image) => and(eq(image.library, library), eq(image.post, post)));
					// Its picture may be another one now: the next page showing it makes its cover anew.
					tx.delete(covers, { library, post });
					tx.put(posts, row);
					for (const address of row.addresses) tx.put(originals, { library, address, language, post });
					const plain = plainText(markdown).normalize("NFC");
					tx.put(texts, { library, post, markdown, plain, folded: folded(plain), words: wordsIn(plain) });
					for (const { path, mime, base64 } of pictures) tx.put(images, { library, post, path, mime, base64 });
					const status = before === undefined ? ("saved" as const) : ("updated" as const);
					return { status, post, topic: topic.name, newTopic: topic.made };
				}, ctx),
			text: ({ library, post }, ctx) =>
				self.tx(async (tx) => {
					const row = await mustHave(tx, library, post);
					const text = await tx.get(texts, { library, post });
					return { row: rowOf(row), markdown: text?.markdown ?? "" };
				}, ctx),
			image: async ({ library, post, path }, ctx) => {
				const row = await images.get({ library, post, path }, ctx);
				if (row === undefined)
					throw invalid("args", `blogs: post ${post} has no picture ${path}`, {
						message: messages.message("noImage"),
					});
				return { mime: row.mime, base64: row.base64 };
			},
			images: async ({ library, post }, ctx) => {
				const found: { path: string; mime: string; base64: string }[] = [];
				const asked = query(Images).where((row) => and(eq(row.library, library), eq(row.post, post)));
				for await (const { path, mime, base64 } of images.rows(asked, ctx)) found.push({ path, mime, base64 });
				return found;
			},
			cover: ({ library, post }, ctx) =>
				self.tx(async (tx) => {
					const { updatedAt, images: count, coverless } = await mustHave(tx, library, post);
					if (count === 0 || coverless) return { cover: null, from: null, updatedAt };
					const kept = await tx.get(covers, { library, post });
					if (kept !== undefined)
						return { cover: { mime: kept.mime, base64: kept.base64 }, from: null, updatedAt };
					// The first picture the text names, else one the post came with.
					const { markdown } = (await tx.get(texts, { library, post })) ?? { markdown: "" };
					for (const { address } of imagesIn(markdown)) {
						const named = imageAddress(address);
						if (named.kind !== "local") continue;
						const image = await tx.get(images, { library, post, path: named.path });
						if (image !== undefined) return { cover: null, from: named.path, updatedAt };
					}
					const { items } = await tx.page(
						images,
						query(Images).where((row) => and(eq(row.library, library), eq(row.post, post))),
						1,
					);
					return { cover: null, from: items[0]?.path ?? null, updatedAt };
				}, ctx),
			keepCover: ({ library, post, updatedAt, cover }, ctx) =>
				self.tx(async (tx) => {
					const row = await mustHave(tx, library, post);
					if (row.updatedAt !== updatedAt) return null;
					if (cover === null) tx.update(posts, { library, post }, { coverless: true });
					else tx.put(covers, { library, post, ...cover });
					return null;
				}, ctx),
			changeFacts: ({ library, changes }, ctx) =>
				self.tx(async (tx) => {
					const named = await topicNamer(tx, library);
					const newTopics: string[] = [];
					for (const { post, topic, summary, publishedAt, translatedAt, language } of changes) {
						const row = await mustHave(tx, library, post);
						if (language !== undefined && language !== "" && language !== row.language) {
							for (const address of row.addresses) {
								const others = await postsAt(tx, library, address);
								if (others.some((other) => other.post !== post && other.language === language))
									throw invalid("args", `blogs: the library has this original in ${language} already`, {
										message: messages.message("languageThere"),
									});
								tx.delete(originals, { library, address, language: row.language });
								tx.put(originals, { library, address, language, post });
							}
						}
						const to = topic === undefined || oneLine(topic) === "" ? undefined : named(topic);
						if (to?.made) newTopics.push(to.name);
						const set = {
							...(topic === undefined ? {} : { topic: to?.topic ?? "" }),
							...(summary === undefined ? {} : { summary: oneLine(summary) }),
							...(publishedAt === undefined ? {} : { publishedAt: publishedAt.trim() }),
							...(translatedAt === undefined || translatedAt === "" ? {} : { translatedAt }),
							...(language === undefined || language === "" ? {} : { language }),
						};
						if (Object.keys(set).length > 0) tx.update(posts, { library, post }, set);
					}
					return { newTopics };
				}, ctx),
			addTopic: ({ library, name }, ctx) =>
				self.tx(async (tx) => {
					if (oneLine(name) === "") throw noName();
					const { topic, made } = (await topicNamer(tx, library))(name);
					return { topic, made };
				}, ctx),
			renameTopic: ({ library, topic, name: written }, ctx) =>
				self.tx(async (tx) => {
					await mustHaveTopic(tx, library, topic);
					const name = oneLine(written);
					if (name === "") throw noName();
					const nameKey = topicKey(name);
					const other = (await topicsOf(tx, library)).find(
						(row) => row.nameKey === nameKey && row.topic !== topic,
					);
					if (other !== undefined)
						throw invalid("args", `blogs: there is a topic ${other.name}`, {
							message: messages.message("topicThere", other.name),
						});
					tx.update(topics, { library, topic }, { name, nameKey });
					return null;
				}, ctx),
			orderTopics: ({ library, topics: order }, ctx) =>
				self.tx(async (tx) => {
					for (const { topic, place } of await topicsOf(tx, library)) {
						const wanted = order.indexOf(topic) + 1;
						if (place !== wanted) tx.update(topics, { library, topic }, { place: wanted });
					}
					return null;
				}, ctx),
			removeTopic: ({ library, topic, into }, ctx) =>
				self.tx(async (tx) => {
					await mustHaveTopic(tx, library, topic);
					if (into === topic) return null;
					if (into !== null) await mustHaveTopic(tx, library, into);
					tx.updateWhere(posts, (row) => and(eq(row.library, library), eq(row.topic, topic)), {
						topic: into ?? "",
					});
					tx.delete(topics, { library, topic });
					return null;
				}, ctx),
			search: async ({ library, query: asked }, ctx) => {
				const words = searchWords(asked);
				if (words.length === 0) return [];
				const phrase = folded(oneLine(asked));
				const facts = new Map<
					PostId,
					{ readonly text: string; readonly title: string; readonly savedAt: number }
				>();
				const names = new Map<string, string>();
				for await (const row of topics.rows(
					query(Topics).where((row) => eq(row.library, library)),
					ctx,
				))
					names.set(row.topic, row.name);
				for await (const row of posts.rows(
					query(Posts).where((row) => eq(row.library, library)),
					ctx,
				))
					facts.set(row.post, {
						text: lowered(
							[
								row.title,
								row.author,
								siteOf(row.sourceUrl),
								names.get(row.topic) ?? "",
								row.summary,
								...row.tags,
							].join(" \n"),
						),
						title: folded(row.title),
						savedAt: row.savedAt,
					});
				const hits: { post: PostId; snippet: string; score: number; savedAt: number }[] = [];
				for await (const row of texts.rows(
					query(Texts).where((row) => eq(row.library, library)),
					ctx,
				)) {
					const fact = facts.get(row.post);
					if (fact === undefined) continue;
					const about = folded(fact.text);
					if (!words.every((word) => row.folded.includes(word.folded) || about.includes(word.folded))) continue;
					// The title first, then the words standing together, then those found just as typed, diacritics and all.
					const text = lowered(row.plain);
					let score = fact.title.includes(phrase) ? 8 : 0;
					if (words.length > 1 && row.folded.includes(phrase)) score += 4 * words.length;
					for (const word of words) {
						if (fact.title.includes(word.folded)) score += 4;
						if (fact.text.includes(word.typed)) score += 2;
						if (text.includes(word.typed)) score += 1;
					}
					hits.push({
						post: row.post,
						snippet: snippetOf({ plain: row.plain, text, folded: row.folded }, words, phrase),
						score,
						savedAt: fact.savedAt,
					});
				}
				return hits
					.sort((a, b) => b.score - a.score || b.savedAt - a.savedAt)
					.map(({ post, snippet }) => ({ post, snippet }));
			},
			chatOf: async (key, ctx) => {
				const row = await chats.get(key, ctx);
				return { session: row?.session ?? null, placed: row?.placed ?? false };
			},
			placeOf: async (key, ctx) => ({ place: (await places.get(key, ctx))?.place ?? null }),
			keepPlace: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(places, row);
					return null;
				}, ctx),
			chatPlaced: (key, ctx) =>
				self.tx(async (tx) => {
					tx.update(chats, key, { placed: true });
					return null;
				}, ctx),
			keepChat: ({ library, reader, post, session }, ctx) =>
				self.tx(async (tx) => {
					await mustHave(tx, library, post);
					// A new chat is made in its place.
					tx.put(chats, { library, reader, post, session, at: epochNow(), placed: true });
					return null;
				}, ctx),
			mark: ({ library, reader, post, read }, ctx) =>
				self.tx(async (tx) => {
					await mustHave(tx, library, post);
					if (read) tx.put(reads, { library, reader, post, at: epochNow() });
					else tx.delete(reads, { library, reader, post });
					return null;
				}, ctx),
			changeTags: ({ library, post, add, remove }, ctx) =>
				self.tx(async (tx) => {
					const row = await mustHave(tx, library, post);
					const gone = new Set(tagsOf(remove));
					const tags = tagsOf([...row.tags.filter((tag) => !gone.has(tag)), ...add]);
					tx.update(posts, { library, post }, { tags });
					return { tags };
				}, ctx),
			remove: ({ library, post }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(posts, { library, post });
					tx.delete(texts, { library, post });
					tx.delete(covers, { library, post });
					tx.deleteWhere(addresses, (row) => and(eq(row.library, library), eq(row.post, post)));
					tx.deleteWhere(originals, (row) => and(eq(row.library, library), eq(row.post, post)));
					tx.deleteWhere(images, (row) => and(eq(row.library, library), eq(row.post, post)));
					tx.deleteWhere(reads, (row) => and(eq(row.library, library), eq(row.post, post)));
					// The sessions are their readers' own and stay.
					tx.deleteWhere(chats, (row) => and(eq(row.library, library), eq(row.post, post)));
					return null;
				}, ctx),
			drop: ({ library }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(posts, (row) => eq(row.library, library));
					tx.deleteWhere(texts, (row) => eq(row.library, library));
					tx.deleteWhere(covers, (row) => eq(row.library, library));
					tx.deleteWhere(topics, (row) => eq(row.library, library));
					tx.deleteWhere(addresses, (row) => eq(row.library, library));
					tx.deleteWhere(originals, (row) => eq(row.library, library));
					tx.deleteWhere(settings, (row) => eq(row.library, library));
					tx.deleteWhere(images, (row) => eq(row.library, library));
					tx.deleteWhere(reads, (row) => eq(row.library, library));
					tx.deleteWhere(chats, (row) => eq(row.library, library));
					tx.deleteWhere(places, (row) => eq(row.library, library));
					return null;
				}, ctx),
		};
	});
}

/** `urls` but `source` and one another, as they compare: a post's other addresses. */
function otherAddresses(source: string, urls: readonly string[]): string[] {
	const seen = new Set([addressKey(source)]);
	return urls.filter((url) => {
		const key = addressKey(url);
		if (key === "" || seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/** An identity's keys as a post's row holds them. */
function storedKeys(identity: Identity) {
	const { addresses, docKey } = keysOf(identity);
	return { addresses: [...addresses], docKey };
}

/** A post's row as the list shows it. */
function rowOf(
	row: Omit<PostRow, "site" | "topic" | "cover"> & { readonly topic: string; readonly coverless: boolean },
): PostRow {
	return {
		post: row.post,
		title: row.title,
		author: row.author,
		site: siteOf(row.sourceUrl),
		sourceUrl: row.sourceUrl,
		alternateUrls: row.alternateUrls,
		docUrl: row.docUrl,
		publishedAt: row.publishedAt,
		tags: row.tags,
		images: row.images,
		missing: row.missing,
		savedAt: row.savedAt,
		updatedAt: row.updatedAt,
		topic: row.topic as TopicId | "", // a topic's id or none: only this store writes the column
		summary: row.summary,
		cover: row.images > 0 && !row.coverless,
		language: row.language,
		translatedAt: row.translatedAt,
	};
}

/** About 160 characters of `row`'s words around the whole search or the first word of it found in them; the start when none is there. */
function snippetOf(
	row: { readonly plain: string; readonly text: string; readonly folded: string },
	words: readonly { readonly folded: string; readonly typed: string }[],
	phrase: string,
): string {
	const inFolded = (sought: string) => {
		const place = row.folded.indexOf(sought);
		return place === -1 ? -1 : placeIn(row.plain, place);
	};
	let at = inFolded(phrase);
	for (const word of words) {
		if (at !== -1) break;
		at = row.text.indexOf(word.typed);
		if (at === -1) at = inFolded(word.folded);
	}
	const start = Math.max(0, at - 60);
	const cut = row.plain.slice(start, start + 160).trim();
	return `${start > 0 ? "…" : ""}${cut}${start + 160 < row.plain.length ? "…" : ""}`;
}

/** The refusal of a topic without a name. */
function noName() {
	return invalid("args", "blogs: a topic needs a name", { message: messages.message("noTopicName") });
}

/** The refusal of a post that isn't in the library (any more). */
export function noPost(post: PostId) {
	return invalid("args", `blogs: no post ${post} in this library`, { message: messages.message("noPost") });
}
