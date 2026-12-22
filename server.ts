// The library on the server: what it is for one caller, over the store. A machine's files are read or written only for
// a caller who may use that machine where the library is open (a person's Use, an agent's Work), checked at each call.
import {
	allow,
	type Caller,
	type Ctx,
	callerKeyOf,
	constant,
	defineFacet,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, ServerRuntime, Things, thingServer, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import {
	checkMachine,
	MachineConnections,
	type MachineHost,
	type MachineKeep,
	machineAnswer,
	reachMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { openChat } from "./chatting.ts";
import {
	ChatsPlace,
	type ImportPreview,
	type ImportResult,
	KnownTexts,
	type LibraryId,
	LibraryKind,
	type PostRow,
	ReadingLanguage,
	rowOfV1,
	rowOfV3,
	rowOfV4,
	type SaveArgs,
	type Saved,
	TranslationModel,
} from "./contract.ts";
import { dayIn } from "./dates.ts";
import { exported } from "./exporting.ts";
import { type IdentityKeys, keysOf, samePost } from "./identity.ts";
import { languageTag } from "./languages.ts";
import { headingOf } from "./markdown.ts";
import { messages } from "./messages.ts";
import { imageAddress, oneLine } from "./own.ts";
import {
	findPosts,
	fingerprint,
	fullPath,
	imagesOf,
	imageType,
	isSame,
	picturesOf,
	placed,
	type ReadPost,
	readPost,
	tagsOf,
} from "./reading.ts";
import { DEFAULT_FOLDER, LibraryStore, noPost, serveStore } from "./store.ts";
import { startTranslation } from "./translating.ts";
import type { Turns } from "./turns.ts";

export default defineFacet((host, self) => {
	workspaceServer(host, ChatsPlace, { making: async () => ({ private: true }) });
	// One turn at a time per reader and post, so two quick presses open one chat.
	const turns: Turns = new Map();
	serveStore(host);
	self.contribute(Preferences, [ReadingLanguage, TranslationModel]);
	host.serve(
		KnownTexts,
		(_params, _principal, _admitted, self) => {
			const rows = self.liveQuery(self.get(LibraryStore, {}).settings.all, {}, { first: 100 });
			return { texts: self.derive([rows], ([{ rows }]) => rows.find(({ texts }) => texts !== "")?.texts ?? "") };
		},
		// It says only which language this plugin's texts were in: anyone signed in may know.
		{ admit: () => constant(allow({})) },
	);
	thingServer(host, LibraryKind, {
		// Holders of the older versions (a session's worker, a page not loaded anew) go on: they get posts and answers as
		// they knew them, and what they send still says all a method needs.
		accepts: { 1: V1, 2: V2, 3: V3, 4: V4 },
		implement: ({ thing: library, workspace, caller, self }) => {
			const store = self.get(LibraryStore, {});
			const things = self.get(Things, {});
			const keep = self.registry(MachineConnections);
			const runtime = self.registry(ServerRuntime);
			const reader = callerKeyOf(caller);
			const reach = (machine: MachineId | undefined, ctx: Ctx<PiRoamPrincipal>) =>
				machineFor({ things, keep: keep.value, workspace, caller }, machine, ctx);
			return {
				posts: () => self.list("posts", [[store.posts.ofLibrary, { library }]]).value,
				settings: () =>
					self.derive([self.liveQuery(store.settings.ofLibrary, { library }, { first: 1 })], ([{ rows }]) => {
						const { language = "", notes = "", folder = DEFAULT_FOLDER } = rows[0] ?? {};
						return { language, notes, folder };
					}),
				changeSettings: ({ language, notes }, ctx) =>
					store.changeSettings(
						{
							library,
							...(language === undefined ? {} : { language: tagOf(language) }),
							...(notes === undefined ? {} : { notes }),
						},
						ctx,
					),
				topics: () => self.list("topics", [[store.topics.ofLibrary, { library }]]).value,
				lengths: () => self.list("lengths", [[store.lengths.ofLibrary, { library }]]).value,
				readPosts: () => self.list("readPosts", [[store.reads.of, { library, reader }]]).value,
				readPost: ({ post }, ctx) => store.text({ library, post }, ctx),
				readImage: ({ post, path }, ctx) => store.image({ library, post, path }, ctx),
				readCover: ({ post }, ctx) => store.cover({ library, post }, ctx),
				keepCover: ({ post, updatedAt, cover }, ctx) =>
					store.keepCover({ library, post, updatedAt, cover: cover === null ? null : coverOf(cover.base64) }, ctx),
				changeFacts: ({ changes }, ctx) =>
					store.changeFacts(
						{
							library,
							changes: changes.map(({ language, translatedAt, ...change }) => ({
								...change,
								...(translatedAt === undefined ? {} : { translatedAt: dayFrom(translatedAt) }),
								...(language === undefined ? {} : { language: tagOf(language) }),
							})),
						},
						ctx,
					),
				addTopic: ({ name }, ctx) => store.addTopic({ library, name }, ctx),
				renameTopic: (args, ctx) => store.renameTopic({ library, ...args }, ctx),
				orderTopics: (args, ctx) => store.orderTopics({ library, ...args }, ctx),
				mergeTopic: (args, ctx) => store.removeTopic({ library, ...args }, ctx),
				removeTopic: ({ topic }, ctx) => store.removeTopic({ library, topic, into: null }, ctx),
				search: ({ query }, ctx) => store.search({ library, query }, ctx),
				findByUrl: async ({ url, language }, ctx) => {
					const asked = { library, sourceUrl: url, alternateUrls: [], docUrl: "", folder: "" };
					const kept = await store.match({ ...asked, language: tagOf(language ?? ""), hash: "", any: true }, ctx);
					return { post: kept?.post ?? null };
				},
				markRead: ({ post, read }, ctx) => store.mark({ library, reader, post, read }, ctx),
				savePost: async (args, ctx) => saved(store, library, args, () => reach(args.machine, ctx), ctx),
				changeTags: (args, ctx) => store.changeTags({ library, ...args }, ctx),
				startTranslation: async ({ language, ...args }, ctx) => {
					const chosen =
						tagOf(language ?? "") || (await store.languageOf({ library, first: FIRST }, ctx)).language;
					return startTranslation({ host: runtime.value.host, workspace }, { ...args, language: chosen }, ctx);
				},
				openChat: (args, ctx) =>
					openChat({ host: runtime.value.host, workspace, library, store, turns }, args, ctx),
				removePost: ({ post }, ctx) => store.remove({ library, post }, ctx),
				previewImport: async (args, ctx) => previewed(store, library, await reach(undefined, ctx), args, ctx),
				runImport: async (args, ctx) => imported(store, library, await reach(undefined, ctx), args, ctx),
				exportPosts: async ({ folder, post }, ctx) => {
					const at = await reach(undefined, ctx);
					const rows = await everyRow((options) => store.posts.ofLibrary.page({ library }, 100, ctx, options));
					const asked = post === undefined ? rows : rows.filter((row) => row.post === post);
					if (post !== undefined && asked.length === 0) throw noPost(post);
					const topics = await everyRow((options) => store.topics.ofLibrary.page({ library }, 100, ctx, options));
					return exported(
						at.env,
						fullPath(at, folder),
						asked,
						async (row) => ({
							row,
							topic: topics.find(({ topic }) => topic === row.topic)?.name ?? "",
							markdown: (await store.text({ library, post: row.post }, ctx)).markdown,
							images: await store.images({ library, post: row.post }, ctx),
						}),
						ctx,
					);
				},
			};
		},
		deleted: async (library, ctx) => {
			await (await ctx.get(LibraryStore, {})).drop({ library }, ctx);
		},
	});
});

/** What the kind's older versions get of the members changed since, each version's posts as `row` shows them. */
function before<Row>(row: (now: PostRow) => Row) {
	return {
		state: {
			posts: ({ rows, ...list }: { rows: PostRow[]; moreAfter: boolean }) => ({ ...list, rows: rows.map(row) }),
		},
		methods: {
			readPost: {
				result: ({ row: now, markdown }: { row: PostRow; markdown: string }) => ({ row: row(now), markdown }),
			},
			startTranslation: SAME,
			findByUrl: SAME,
			previewImport: SAME,
			runImport: SAME,
		},
	};
}

/** Arguments that gained fields a caller may leave out. */
const SAME = { args: <T>(args: T) => args };

const [ROWS_V1, ROWS_V3] = [before(rowOfV1), before(rowOfV3)];
const V1 = {
	...ROWS_V1,
	methods: {
		...ROWS_V1.methods,
		savePost: {
			...SAME,
			result: ({ status, post, images, missing }: Saved) => ({ status, post, images, missing }),
		},
	},
};
const V2 = { ...V1, methods: { ...V1.methods, openChat: SAME } };
const { state: STATE_V4, methods: READ_V4 } = before(rowOfV4);
const V4 = { state: STATE_V4, methods: { readPost: READ_V4.readPost, savePost: SAME, changeFacts: SAME } };
const V3 = { ...ROWS_V3, methods: { ...ROWS_V3.methods, savePost: SAME, changeFacts: SAME, openChat: SAME } };

/** `written` as a language's one tag, `""` as it is; refused when it is no tag. */
function tagOf(written: string): string {
	if (written.trim() === "") return "";
	const tag = languageTag(written);
	if (tag === undefined)
		throw invalid("args", `blogs: ${written} is no language tag, such as en or pt-BR`, {
			message: messages.message("badLanguage", written),
		});
	return tag;
}

/** `written` as a day, `""` as it is; refused when it is none. */
function dayFrom(written: string): string {
	const day = dayIn(written);
	if (day === "" && written.trim() !== "")
		throw invalid("args", `blogs: ${written} is no day, such as 2026-01-31`, {
			message: messages.message("badDay", written),
		});
	return day;
}

type Store = Reference<typeof LibraryStore>;

/** Every row of a list, read page by page. */
async function everyRow<Row>(
	page: (options: { readonly after?: string }) => Promise<{ readonly items: readonly Row[]; readonly next?: string }>,
): Promise<readonly Row[]> {
	const rows: Row[] = [];
	for (let after: string | undefined; ; ) {
		const { items, next } = await page(after === undefined ? {} : { after });
		rows.push(...items);
		if (next === undefined) return rows;
		after = next;
	}
}

/** A cover a page made, its type read from its bytes: a small WebP or JPEG, or refused. */
function coverOf(base64: string) {
	const mime = imageType(Buffer.from(base64, "base64"));
	if (mime !== "image/webp" && mime !== "image/jpeg")
		throw invalid("args", "blogs: a cover is a WebP or JPEG picture", { message: messages.message("badCover") });
	return { mime, base64 };
}

/** The host of `machine` (This device when left out) for `caller`, who must be allowed to use it at `workspace`. */
async function machineFor(
	{
		things,
		keep,
		workspace,
		caller,
	}: {
		readonly things: Reference<typeof Things>;
		readonly keep: MachineKeep;
		readonly workspace: WorkspaceId;
		readonly caller: Caller;
	},
	machine: MachineId | undefined,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<MachineHost> {
	const id = machine ?? (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	if (id === "") throw unreachable(id);
	checkMachine(id, caller, await machineAnswer(things, workspace, id, caller, ctx));
	const at = await reachMachine(things, keep, workspace, id, ctx);
	if (at === undefined) throw unreachable(id);
	return at;
}

function unreachable(machine: string) {
	return invalid("args", `blogs: machine ${machine} can't be reached`, { message: messages.message("unreachable") });
}

/** Saves what `args` hand over: a file is read as an import reads it, what `args` say of the post going first. */
async function saved(
	store: Store,
	library: LibraryId,
	args: SaveArgs,
	reach: () => Promise<MachineHost>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Saved> {
	const { file, images: given = [] } = args;
	const said = tagOf(args.language ?? "");
	const day = dayFrom(args.translatedAt ?? "");
	if ((args.markdown === undefined) === (file === undefined))
		throw invalid("args", "blogs: a save takes either `markdown` or `file`", {
			message: messages.message("saveWhat"),
		});
	const at = file === undefined && given.length === 0 ? undefined : await reach();
	const files = new Map<string, string>();
	for (const { path, file: from } of given) {
		const address = imageAddress(path);
		if (address.kind !== "local")
			throw invalid("args", `blogs: ${path} is no relative path below the post, such as images/a.png`, {
				message: messages.message("badImagePath", path),
			});
		files.set(address.path, fullPath(at!, from));
	}
	let read: ReadPost;
	if (file !== undefined) {
		const found = await findPosts(at!.env, await placed(at!, file, ctx), ctx);
		const candidate = found.candidates[0];
		if (candidate === undefined || found.candidates.length !== 1)
			throw invalid("args", `blogs: ${file} holds ${found.candidates.length} posts; name one Markdown file`, {
				message: messages.message("notMarkdown"),
			});
		const post = await readPost(at!.env, candidate, ctx);
		if ("why" in post)
			throw invalid("args", `blogs: ${file} can't be read: ${post.why}`, {
				message: messages.message("unreadable", file),
			});
		if (files.size === 0) read = post;
		else {
			const pictures = await imagesOf(post.markdown, picturesOf(at!.env, candidate.folder, files, ctx));
			read = { ...post, ...pictures };
		}
	} else {
		const markdown = args.markdown!.replace(/\r\n?/g, "\n");
		if (markdown.trim() === "")
			throw invalid("args", "blogs: an empty post", { message: messages.message("emptyPost") });
		// The text comes with no folder: only the files given are read.
		const pictures = await imagesOf(
			markdown,
			at === undefined ? async () => ({ kind: "notFound" }) : picturesOf(at.env, undefined, files, ctx),
		);
		const title = headingOf(markdown) ?? "";
		read = {
			title,
			markdown,
			...pictures,
			sourceUrl: "",
			alternateUrls: [],
			docUrl: "",
			author: "",
			publishedAt: "",
			translatedAt: "",
			tags: [],
			topic: "",
			summary: "",
			language: "",
			badMeta: false,
		};
	}
	const post = {
		...read,
		title: args.title?.trim() || read.title,
		sourceUrl: args.sourceUrl?.trim() || read.sourceUrl,
		alternateUrls: args.alternateUrls ?? read.alternateUrls,
		docUrl: args.docUrl?.trim() || read.docUrl,
		author: args.author?.trim() || read.author,
		publishedAt: args.publishedAt?.trim() || read.publishedAt,
		translatedAt: day || read.translatedAt,
		tags: tagsOf([...read.tags, ...(args.tags ?? [])]),
		topic: oneLine(args.topic ?? "") || read.topic,
		summary: oneLine(args.summary ?? "") || read.summary,
	};
	if (post.title === "")
		throw invalid("args", "blogs: a post needs a title", { message: messages.message("noTitle") });
	const { badMeta: _badMeta, ...kept } = post;
	// Where an agent wrote its draft says nothing of the post: no folder is kept.
	const { post: id, ...answer } = await store.save(
		{
			library,
			...asStored(kept),
			// What says none is in the library's language: a save makes that post, never another language's anew.
			language: said || read.language || (await store.languageOf({ library, first: FIRST }, ctx)).language,
			first: FIRST,
			folder: "",
			hash: fingerprint(kept),
			replace: args.replace === true,
		},
		ctx,
	);
	return { ...answer, post: id, images: kept.images.length, missing: [...kept.missing] };
}

/** A read post as the store's arguments take it (its own arrays). */
function asStored(post: Omit<ReadPost, "badMeta">) {
	return {
		...post,
		alternateUrls: [...post.alternateUrls],
		tags: [...post.tags],
		images: [...post.images],
		missing: [...post.missing],
	};
}

/** What identifies `post`, read from folder `folder`, as the store takes it. */
function identityOf(post: ReadPost, folder: string) {
	const { sourceUrl, alternateUrls, docUrl, language } = post;
	return { sourceUrl, alternateUrls: [...alternateUrls], docUrl, folder, language };
}

/** A post read before from the same folder: another language of one original is no repeat of it. */
type Seen = IdentityKeys & { readonly language: string };

/** The language of the first post of a library, where neither the post nor its people say one. */
const FIRST = "en";

/** What an import of `folder` would do. */
async function previewed(
	store: Store,
	library: LibraryId,
	at: MachineHost,
	{ folder, language }: { readonly folder: string; readonly language?: string },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<ImportPreview> {
	const found = await findPosts(at.env, await placed(at, folder, ctx), ctx);
	const usual = (await store.languageOf({ library, first: tagOf(language ?? "") || FIRST }, ctx)).language;
	const preview: ImportPreview = { folder: found.folder, entries: [], unreadable: [...found.unreadable] };
	const seen: Seen[] = [];
	for (const candidate of found.candidates) {
		const post = await readPost(at.env, candidate, ctx);
		if ("why" in post) {
			preview.unreadable.push({ name: candidate.name, why: post.why });
			continue;
		}
		const identity = identityOf(post, candidate.key);
		const said = post.language || usual;
		const hash = fingerprint(post);
		const kept = await store.match({ library, ...identity, hash, any: false }, ctx);
		const repeated = seen.some((one) => one.language === said && samePost(one, keysOf(identity)));
		seen.push({ ...keysOf(identity), language: said });
		preview.entries.push({
			name: candidate.name,
			title: post.title,
			status: repeated ? "repeated" : kept === null ? "new" : isSame(kept, post, hash) ? "same" : "changed",
			images: post.images.length,
			missing: [...post.missing],
			badMeta: post.badMeta,
		});
	}
	return preview;
}

/** Imports the posts of `folder`, one commit each: one that fails or a call cut off leaves the others imported. */
async function imported(
	store: Store,
	library: LibraryId,
	at: MachineHost,
	{ folder, update, language }: { readonly folder: string; readonly update: boolean; readonly language?: string },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<ImportResult> {
	const found = await findPosts(at.env, await placed(at, folder, ctx), ctx);
	const first = tagOf(language ?? "") || FIRST;
	const usual = (await store.languageOf({ library, first }, ctx)).language;
	const result: ImportResult = { imported: 0, updated: 0, skipped: 0, unreadable: [...found.unreadable], missing: [] };
	const seen: Seen[] = [];
	for (const candidate of found.candidates) {
		const post = await readPost(at.env, candidate, ctx);
		if ("why" in post) {
			result.unreadable.push({ name: candidate.name, why: post.why });
			continue;
		}
		const { badMeta: _badMeta, ...kept } = post;
		const identity = identityOf(post, candidate.key);
		const said = post.language || usual;
		const hash = fingerprint(kept);
		const repeated = seen.some((one) => one.language === said && samePost(one, keysOf(identity)));
		seen.push({ ...keysOf(identity), language: said });
		const before = await store.match({ library, ...identity, hash, any: false }, ctx);
		const { status } =
			repeated || (before !== null && isSame(before, post, hash))
				? { status: "exists" as const }
				: await store.save(
						{
							library,
							...asStored(kept),
							first,
							folder: candidate.key,
							hash,
							replace: update,
						},
						ctx,
					);
		if (status === "exists") {
			result.skipped++;
			continue;
		}
		if (status === "saved") result.imported++;
		else result.updated++;
		if (post.missing.length > 0) result.missing.push({ title: post.title, missing: [...post.missing] });
	}
	return result;
}
