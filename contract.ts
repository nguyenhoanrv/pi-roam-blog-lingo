// The library kind (`hoan.blogs.library`): one per Pi, seeded in Global. Read lists, searches and reads posts and keeps
// the caller's own read marks; Write saves posts, changes tags and starts translations; Edit (people) deletes posts,
// imports from and exports to folders of a machine. Data only: every facet imports it.
import {
	agentTool,
	arr,
	type Brand,
	bool,
	EpochMs,
	editor,
	type IdOf,
	int,
	listOf,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	Server,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { TEXTS } from "./languages.ts";
import { messages } from "./messages.ts";
import { blogsPlugin } from "./plugin.ts";

/** The library's one view: the list, and a post read in it. */
export const LibraryView = blogsPlugin.view("library");

/**
 * The place a person's chats about posts live in, one per person: Private, made for them at their first chat. Nobody is
 * offered to make one (no `make`): only the plugin does (`chats-place.ts`).
 */
export const ChatsPlace = blogsPlugin.workspace("chats", { leaf: false, input: obj({}), showsThings: true });

/** The chats place's own view: its chats. */
export const ChatsView = blogsPlugin.view("chats");

/**
 * The language a person reads this plugin's texts in: one it has, or `pi` for what their Pi is in; `null` while they
 * chose none (`KnownTexts` says which it is then).
 */
export const ReadingLanguage = blogsPlugin.preference("texts", {
	version: 1,
	schema: union([oneOf(...TEXTS, "pi"), nul()]),
	default: null,
});

/** The model a person last chose to translate with, its thinking level too; `null`: none yet. Theirs on every device. */
export const TranslationModel = blogsPlugin.preference("translation-model", {
	version: 1,
	schema: union([ModelChoice, nul()]),
	default: null,
});

/**
 * What a person who chose none reads this plugin in: `""`, as their Pi is; else the language it was in before it knew
 * two (a library made then goes on as its people know it).
 */
export const KnownTexts = blogsPlugin.remote("known-texts", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { texts: str() },
});

/** The tile that opens the library from Home and Switch app. */
export const LibraryApp = blogsPlugin.app("library-app");

/** The largest Markdown text of a post, in UTF-8 bytes. */
export const MARKDOWN_BYTES_MAX = 5 * 1024 * 1024;

/** The largest picture, in bytes; a larger one is reported as missing. */
export const IMAGE_BYTES_MAX = 20 * 1024 * 1024;

/** The largest sum of a post's pictures, in bytes; the pictures past it are reported as missing. */
export const POST_IMAGES_BYTES_MAX = 60 * 1024 * 1024;

/** A post's id. */
export type PostId = Brand<string, "hoan.blogs.post">;

/** A post's id (see `PostId`). */
export const PostId = str<PostId>();

/** Why a picture a post names isn't kept in the library. */
const MissingWhy = oneOf("notFound", "outside", "remote", "notImage", "tooLarge", "unreadable", "html", "declared");

/** A picture a post names that the library doesn't hold: its address as written, and why. */
export const Missing = obj({ path: str(), why: MissingWhy });

/** A missing picture (see `Missing`). */
export type Missing = Static<typeof Missing>;

/** A topic's id. */
export type TopicId = Brand<string, "hoan.blogs.topic">;

/** A topic's id (see `TopicId`). */
export const TopicId = str<TopicId>();

/** A topic, a field the posts under it are about; `placed`: a person put it where it stands among the others. */
export const TopicRow = obj({ topic: TopicId, name: str(), placed: bool() });

/** A topic (see `TopicRow`). */
export type TopicRow = Static<typeof TopicRow>;

/** A topic's name as written: trimmed on the server; two alike but for case and diacritics are one. */
export const TopicName = str({ max: 60 });

/** The largest picture a page hands over as a post's cover, in base64 characters. */
export const COVER_BASE64_MAX = 60_000;

/** The facts of a post every version of the kind had. */
const POST_FIELDS = {
	post: PostId,
	title: str(),
	author: str(),
	/** The host of the original's address. */
	site: str(),
	sourceUrl: str(),
	/** The original's other addresses (a cross-post). */
	alternateUrls: arr(str()),
	docUrl: str(),
	/** As the post says it, `YYYY-MM-DD` where it is a date. */
	publishedAt: str(),
	tags: arr(str()),
	images: int(),
	missing: arr(Missing),
	savedAt: EpochMs,
	updatedAt: EpochMs,
};

/** A post as versions 1 and 2 of the kind showed it: never changed. */
const PostRowV1 = obj(POST_FIELDS);

const SHELVED_FIELDS = {
	...POST_FIELDS,
	/** The topic it stands under; `""`: none yet. */
	topic: union([TopicId, lit("")]),
	/** What it says, in one sentence. */
	summary: str(),
	/** It has a picture to show beside its title (`readCover`). */
	cover: bool(),
};

/** A post as version 3 of the kind showed it: never changed. */
const PostRowV3 = obj(SHELVED_FIELDS);

const LANGUAGE_FIELDS = {
	...SHELVED_FIELDS,
	/** The language its text is in, as `languageTag` spells it. */
	language: str(),
};

/** A post as version 4 of the kind showed it: never changed. */
const PostRowV4 = obj(LANGUAGE_FIELDS);

/** A post as the list shows it; a text not known is `""`. */
export const PostRow = obj({
	...LANGUAGE_FIELDS,
	/** The day it was translated, `YYYY-MM-DD`: the day the library first had it, unless something said another. */
	translatedAt: str(),
});

/** How many words a post's text has, for the minutes it takes. */
export const PostLength = obj({ post: PostId, words: int() });

/** A post as the list shows it (see `PostRow`). */
export type PostRow = Static<typeof PostRow>;

/** A tag as written: trimmed and lower-cased on the server. */
export const Tag = str({ min: 1, max: 60 });

/** A path on a machine as typed: full, or below the home folder with `~`. */
const TypedFile = str({ min: 1, max: 4096 });

const Line = str({ max: 1000 });
const Address = str({ max: 4000 });

/** What a save hands over but the original's facts: the text itself or a Markdown file of a machine, its pictures. */
export const SAVE_FIELDS = {
	title: opt(Line),
	markdown: opt(str({ max: MARKDOWN_BYTES_MAX })),
	file: opt(TypedFile),
	author: opt(Line),
	tags: opt(arr(Tag, { max: 50 })),
	/** Files read for pictures the text names: `path` as it names one. */
	images: opt(arr(obj({ path: TypedFile, file: TypedFile }), { max: 500 })),
	/** The machine the files are on: This device when left out. */
	machine: opt(MachineId),
	/** Writes over the post the library has of the same original. */
	replace: opt(bool()),
};

/** Where the original is and when it was published, named for the server; the agents' tool names them its way. */
export const ORIGIN_FIELDS = {
	sourceUrl: opt(Address),
	alternateUrls: opt(arr(Address, { max: 20 })),
	docUrl: opt(Address),
	publishedAt: opt(str({ max: 100 })),
};

/** What a save hands over in versions 1 and 2 of the kind: never changed. */
const SaveArgsV1 = obj({ ...SAVE_FIELDS, ...ORIGIN_FIELDS });

/** Where a post stands and what it says, as a save hands it over; `""` counts as left out. */
export const SHELF_FIELDS = {
	/** A topic by name: made when there is none of it. */
	topic: opt(TopicName),
	summary: opt(str({ max: 500 })),
};

/** What a save handed over in version 3 of the kind: never changed. */
const SaveArgsV3 = obj({ ...SAVE_FIELDS, ...ORIGIN_FIELDS, ...SHELF_FIELDS });

/** A language as written: a BCP 47 tag, brought to one spelling on the server (`languageTag`). */
export const LanguageTag = str({ max: 100 });

const SAVE_V4_FIELDS = {
	...SAVE_FIELDS,
	...ORIGIN_FIELDS,
	...SHELF_FIELDS,
	/** The text's language: the library's when left out. */
	language: opt(LanguageTag),
};

/** What a save handed over in version 4 of the kind: never changed. */
const SaveArgsV4 = obj(SAVE_V4_FIELDS);

/** A day as written, `YYYY-MM-DD`, checked on the server; `""` counts as left out. */
export const DayText = str({ max: 10 });

/** What a save hands over (see `SAVE_FIELDS`, `ORIGIN_FIELDS`, `SHELF_FIELDS`). */
export const SaveArgs = obj({
	...SAVE_V4_FIELDS,
	/** The day it was translated: today, or the day the post there has, when left out. */
	translatedAt: opt(DayText),
});

/** What a save hands over (see `SaveArgs`). */
export type SaveArgs = Static<typeof SaveArgs>;

const SAVED_FIELDS = {
	status: oneOf("saved", "updated", "exists"),
	post: PostId,
	images: int(),
	missing: arr(Missing),
};

/** What a save answered in versions 1 and 2 of the kind: never changed. */
const SavedV1 = obj(SAVED_FIELDS);

/** What a save did: `exists` changed nothing (the library has the post, and `replace` wasn't asked). */
export const Saved = obj({
	...SAVED_FIELDS,
	/** The name of the topic the post stands under now; `""`: none. */
	topic: str(),
	/** The save made that topic. */
	newTopic: bool(),
});

/** What a save did (see `Saved`). */
export type Saved = Static<typeof Saved>;

/** Why an entry of an import folder can't be read as a post. */
export const UnreadableWhy = oneOf("denied", "noMarkdown", "severalMarkdown", "link", "outside", "tooLarge", "empty");

/** Why an entry can't be read (see `UnreadableWhy`). */
export type UnreadableWhy = Static<typeof UnreadableWhy>;

/** An entry of an import folder that is no readable post. */
const Unreadable = obj({ name: str(), why: UnreadableWhy });

/**
 * A post found in an import folder: `new`; `same` (the library has it as it is); `changed` (the library has it, its
 * text, facts or pictures differ); `repeated` (an earlier entry of this folder is the same post).
 */
const FoundEntry = obj({
	name: str(),
	title: str(),
	status: oneOf("new", "same", "changed", "repeated"),
	images: int(),
	missing: arr(Missing),
	/** `meta.json` is there but is no JSON object: imported without it. */
	badMeta: bool(),
});

/** What an import of a folder would do. */
export const ImportPreview = obj({ folder: str(), entries: arr(FoundEntry), unreadable: arr(Unreadable) });

/** What an import of a folder would do (see `ImportPreview`). */
export type ImportPreview = Static<typeof ImportPreview>;

/** What an import did. */
export const ImportResult = obj({
	imported: int(),
	updated: int(),
	skipped: int(),
	unreadable: arr(Unreadable),
	missing: arr(obj({ title: str(), missing: arr(Missing) })),
});

/** What an import did (see `ImportResult`). */
export type ImportResult = Static<typeof ImportResult>;

/** What an export wrote: the folder, the posts' folders in it, and the names left alone because they are there. */
export const ExportResult = obj({ folder: str(), written: arr(str()), skipped: arr(str()) });

/** What an export wrote (see `ExportResult`). */
export type ExportResult = Static<typeof ExportResult>;

/** A post its reader marked as read. */
export const ReadMark = obj({ post: PostId });

/** The longest passage a chat takes, in characters: past it the passage is cut, and says so. */
export const PASSAGE_MAX = 4_000;

/** A passage a reader selected: its words, the heading it stands under (`""`: none), and what was done to it. */
export const Passage = obj({
	text: str({ min: 1, max: PASSAGE_MAX }),
	heading: str({ max: 500 }),
	/** Only its first `PASSAGE_MAX` characters are here. */
	cut: bool(),
	/** It is all code. */
	code: bool(),
});

/** A passage a reader selected (see `Passage`). */
export type Passage = Static<typeof Passage>;

/** A passage sent to be explained, as the chat's transcript keeps and draws it. */
export const PassageEntry = blogsPlugin.entry<Passage>("passage");

/**
 * What opening the caller's chat about a post answers: its session, and whether the passage to explain was sent
 * (`false` also when none was asked); `noModel`: there is no chat yet and no model to start one with, nothing made.
 */
export const ChatOpened = union([
	obj({ kind: lit("open"), session: WorkspaceId, sent: bool() }),
	obj({ kind: lit("noModel") }),
]);

const FACTS_FIELDS = {
	post: PostId,
	topic: opt(TopicName),
	summary: opt(str({ max: 500 })),
	publishedAt: opt(str({ max: 100 })),
};

/** What version 3 of the kind took: never changed. */
const FactsChangeV3 = obj(FACTS_FIELDS);

const FACTS_V4_FIELDS = {
	...FACTS_FIELDS,
	/** The language its text really is in; never taken away. */
	language: opt(LanguageTag),
};

/** What version 4 of the kind took: never changed. */
const FactsChangeV4 = obj(FACTS_V4_FIELDS);

/** What a post's facts become; one left out stays, `""` takes it away. A topic by name: made when there is none of it. */
export const FactsChange = obj({
	...FACTS_V4_FIELDS,
	/** The day it was translated; never taken away. */
	translatedAt: opt(DayText),
});

/** How long the library's own notes for its translators may be. */
export const NOTES_MAX = 4000;

/** What a library is set to. */
export const Settings = obj({
	/** The language posts are translated into unless another is asked; `""`: none chosen yet. */
	language: str(),
	/** What its people want of a translation's voice and terms, for the agents that write one. */
	notes: str(),
	/** The folder an import offers. */
	folder: str(),
});

/** What a library is set to (see `Settings`). */
export type Settings = Static<typeof Settings>;

/** Which of the plugin's texts to name things in that the server makes for a person: those they read the page in. */
export const TextsLanguage = oneOf(...TEXTS);

/** A small picture of a post, in base64. */
const Cover = obj({ mime: str(), base64: str({ max: COVER_BASE64_MAX }) });

/** The library as first shipped (0.1.0): the base of its history, never changed; the tests write an old store with it. */
export const LibraryKindV1 = blogsPlugin.thing("library", {
	version: 1,
	state: {
		/** Every post, the newest saved first. */
		posts: listOf(PostRowV1),
		/** The posts the caller marked as read. */
		readPosts: listOf(ReadMark),
	},
	methods: {
		/** A post, its Markdown whole. */
		readPost: method(obj({ post: PostId }), obj({ row: PostRowV1, markdown: str() })),
		/** One picture of a post by its normalised path in the Markdown, in base64. */
		readImage: method(obj({ post: PostId, path: str() }), obj({ mime: str(), base64: str() })),
		/** The posts holding every word of `query` in title, author, site, tags or text, the best first. */
		search: method(obj({ query: str({ max: 200 }) }), arr(obj({ post: PostId, snippet: str() }))),
		/** The post kept of web address `url`, compared normalised. */
		findByUrl: method(obj({ url: Address }), obj({ post: union([PostId, nul()]) })),
		/** Sets the caller's own read mark. */
		markRead: method(obj({ post: PostId, read: bool() })),
		savePost: method(SaveArgsV1, SavedV1),
		/** Adds and removes tags; answers the tags kept. */
		changeTags: method(
			obj({ post: PostId, add: arr(Tag, { max: 50 }), remove: arr(Tag, { max: 50 }) }),
			obj({ tags: arr(str()) }),
		),
		/** Makes a session as the calling person and sends it their request to translate `url`. */
		startTranslation: method(
			obj({ url: Address, model: opt(ModelChoice) }),
			obj({ session: WorkspaceId, sent: bool() }),
		),
		removePost: method(obj({ post: PostId })),
		/** Reads a folder (or one Markdown file) of This device and says what an import would do; changes nothing. */
		previewImport: method(obj({ folder: TypedFile }), ImportPreview),
		/** Imports it: new posts, and with `update` those that changed. */
		runImport: method(obj({ folder: TypedFile, update: bool() }), ImportResult),
		/** Writes posts as Markdown folders of This device (every post, or one); never over a folder that is there. */
		exportPosts: method(obj({ folder: TypedFile, post: opt(PostId) }), ExportResult),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["posts", "readPosts", "readPost", "readImage", "search", "findByUrl", "markRead"],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickWrite"),
			gives: ["read", "savePost", "changeTags", "startTranslation"],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: ["write", "removePost", "previewImport", "runImport", "exportPosts"],
			atLeast: editor,
		},
	},
	// A new library's; one there keeps the name its people know.
	seed: { name: "Blog library", input: {} },
});

/** The library of 0.2.0 and 0.2.1, with the chats: never changed. */
export const LibraryKindV2 = LibraryKindV1.evolve((e) =>
	e
		/**
		 * The calling person's one chat about `post`, made as them where there is none they can still write to; with
		 * `explain`, their request to explain that passage sent in it. `model`: what a new one starts on (`null`: there is
		 * none to choose; left out: the place's default).
		 */
		.addMethod(
			"openChat",
			obj({ post: PostId, model: opt(union([ModelChoice, nul()])), explain: opt(Passage) }),
			ChatOpened,
		)
		.changeTick("read", {
			gives: ["posts", "readPosts", "readPost", "readImage", "search", "findByUrl", "markRead", "openChat"],
		}),
);

/** The library of 0.3.0 to 0.4.0, with topics and covers: never changed. */
export const LibraryKindV3 = LibraryKindV2.evolve((e) =>
	e
		.state("posts", listOf(PostRowV3))
		/** The topics, those a person placed first, in their order (`inOrder` puts the others after them). */
		.addState("topics", listOf(TopicRow))
		/** Each post's length. */
		.addState("lengths", listOf(PostLength))
		.result("readPost", obj({ row: PostRowV3, markdown: str() }))
		.args("savePost", SaveArgsV3)
		.result("savePost", Saved)
		.args("startTranslation", obj({ url: Address, model: opt(ModelChoice), topic: opt(TopicName) }))
		/**
		 * The small picture kept of a post (`cover`), else the path of the picture to make one from (`from`: a page draws
		 * it small and hands it over by `keepCover`); both `null`: it has none.
		 */
		.addMethod(
			"readCover",
			obj({ post: PostId }),
			obj({ cover: union([Cover, nul()]), from: union([str(), nul()]), updatedAt: EpochMs }),
		)
		/** Keeps the small picture made from the post as it was at `updatedAt`; `null`: its picture can't be drawn. */
		.addMethod("keepCover", obj({ post: PostId, updatedAt: EpochMs, cover: union([Cover, nul()]) }), nul())
		/** Changes the facts of posts, all or none; answers the names of the topics it made. */
		.addMethod("changeFacts", obj({ changes: arr(FactsChangeV3, { max: 500 }) }), obj({ newTopics: arr(str()) }))
		.addMethod("addTopic", obj({ name: TopicName }), obj({ topic: TopicId, made: bool() }))
		.addMethod("renameTopic", obj({ topic: TopicId, name: TopicName }), nul())
		/** Places the topics in this order; one not named stands after them by its posts. None named: all by their posts. */
		.addMethod("orderTopics", obj({ topics: arr(TopicId, { max: 1000 }) }), nul())
		/** Puts the posts of a topic under another, and removes it. */
		.addMethod("mergeTopic", obj({ topic: TopicId, into: TopicId }), nul())
		/** Removes a topic: its posts stay, under none. */
		.addMethod("removeTopic", obj({ topic: TopicId }), nul())
		.changeTick("read", {
			gives: [
				"posts",
				"topics",
				"lengths",
				"readPosts",
				"readPost",
				"readImage",
				"readCover",
				"search",
				"findByUrl",
				"markRead",
				"openChat",
			],
		})
		.changeTick("write", {
			gives: ["read", "savePost", "changeTags", "changeFacts", "addTopic", "keepCover", "startTranslation"],
		})
		.changeTick("edit", {
			gives: [
				"write",
				"renameTopic",
				"orderTopics",
				"mergeTopic",
				"removeTopic",
				"removePost",
				"previewImport",
				"runImport",
				"exportPosts",
			],
		}),
);

/** The library of 0.5.0 and 0.5.1, with languages and settings: never changed. */
export const LibraryKindV4 = LibraryKindV3.evolve((e) =>
	e
		.state("posts", listOf(PostRowV4))
		.addState("settings", Settings)
		.result("readPost", obj({ row: PostRowV4, markdown: str() }))
		.args("savePost", SaveArgsV4)
		.args("changeFacts", obj({ changes: arr(FactsChangeV4, { max: 500 }) }))
		/** With `language`, only the post kept in it; without, the library's language first. */
		.args("findByUrl", obj({ url: Address, language: opt(LanguageTag) }))
		.args(
			"startTranslation",
			obj({
				url: Address,
				model: opt(ModelChoice),
				topic: opt(TopicName),
				language: opt(LanguageTag),
				texts: opt(TextsLanguage),
			}),
		)
		.args(
			"openChat",
			obj({
				post: PostId,
				model: opt(union([ModelChoice, nul()])),
				explain: opt(Passage),
				texts: opt(TextsLanguage),
			}),
		)
		/** `language`: of the files that say none, where the library has none chosen yet. */
		.args("previewImport", obj({ folder: TypedFile, language: opt(LanguageTag) }))
		.args("runImport", obj({ folder: TypedFile, update: bool(), language: opt(LanguageTag) }))
		/** Changes what it is set to; what is left out stays. */
		.addMethod("changeSettings", obj({ language: opt(LanguageTag), notes: opt(str({ max: NOTES_MAX })) }), nul())
		.changeTick("read", {
			gives: [
				"posts",
				"topics",
				"lengths",
				"settings",
				"readPosts",
				"readPost",
				"readImage",
				"readCover",
				"search",
				"findByUrl",
				"markRead",
				"openChat",
			],
		})
		.changeTick("edit", {
			gives: [
				"write",
				"changeSettings",
				"renameTopic",
				"orderTopics",
				"mergeTopic",
				"removeTopic",
				"removePost",
				"previewImport",
				"runImport",
				"exportPosts",
			],
		}),
);

/**
 * The library: posts in any language, their topics and covers, what it is set to, the caller's read marks and chats, and
 * what may be done with them.
 */
export const LibraryKind = LibraryKindV4.evolve((e) =>
	e
		.state("posts", listOf(PostRow))
		.result("readPost", obj({ row: PostRow, markdown: str() }))
		.args("savePost", SaveArgs)
		.args("changeFacts", obj({ changes: arr(FactsChange, { max: 500 }) })),
);

/** `row` as version 4 of the kind showed it. */
export function rowOfV4({ translatedAt: _translatedAt, ...row }: PostRow) {
	return row;
}

/** `row` as version 3 of the kind showed it. */
export function rowOfV3({ translatedAt: _translatedAt, language: _language, ...row }: PostRow) {
	return row;
}

/** `row` as versions 1 and 2 of the kind showed it. */
export function rowOfV1({
	translatedAt: _translatedAt,
	topic: _topic,
	summary: _summary,
	cover: _cover,
	language: _language,
	...row
}: PostRow) {
	return row;
}

/** The agents' tool that saves a post, as a transcript's calls carry it. */
export const SAVE_TOOL = agentTool(LibraryKind.name, "save");

/** The library's id: a thing of `LibraryKind`. */
export type LibraryId = IdOf<typeof LibraryKind>;

/** The library's id (see `LibraryId`). */
export const LibraryId = str<LibraryId>();
