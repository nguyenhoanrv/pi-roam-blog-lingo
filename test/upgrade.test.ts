// The stores older versions wrote (`old-stores.ts`), each opened by this version: every post, picture, tag, mark and chat
// is there, what is new is filled in, and pages and workers from before go on.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { dirname } from "node:path";
import { after, before, describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type Reference,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import {
	KnownTexts,
	type LibraryId,
	LibraryKind,
	LibraryKindV1,
	LibraryKindV2,
	LibraryKindV3,
	LibraryKindV4,
	type Passage,
} from "../contract.ts";
import { dayAt } from "../dates.ts";
import { emptyFolder, PNG } from "./fixtures.ts";
import { OLD_TEXT, oldPostIn, putTables, storeOfVersion, VERSIONS, type Version } from "./old-stores.ts";
import { pluginCopy } from "./plugin-copy.ts";

let plugin: string;

before(async () => {
	plugin = await pluginCopy();
});
after(() => rm(dirname(plugin), { recursive: true, force: true }));

type Library = Reference<typeof LibraryKind.contract>;

const PASSAGE: Passage = { text: "bộ nhớ", heading: "", cut: false, code: false };

/** Whether `version` is `since` or later. */
const has = (version: Version, since: Version) => VERSIONS.indexOf(version) >= VERSIONS.indexOf(since);

/** A server that starts on the store `version` wrote, its people's chats real sessions of before the update. */
async function opened(version: Version) {
	const folder = await emptyFolder();
	await oldPostIn(folder);
	const first = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	let now: TestServer | undefined;
	const close = async () => {
		await (now ?? first).close(context);
		await rm(folder, { recursive: true, force: true });
	};
	try {
		const { library, pi } = await first.host.root(async (ctx) => {
			const one = await ctx.get(OneThing, { kind: LibraryKind.name });
			const library = (await until(one.thing, (thing) => thing !== "", within("the library", ctx))) as LibraryId;
			return { library, pi: await (await ctx.get(Things, {})).pi({}, ctx) };
		}, context);
		const owner = await machineOwner(first, context);
		const ann = await person(first, { name: "Ann", in: [pi], role: "editor" }, context);
		const script = ["Trước.", "Sau."];
		const provider = await testModelProvider(first, { workspace: pi, by: owner, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const on = () => now ?? first;
		const as = async <T>(who: PagePerson, fn: (held: Library, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
			(await on().client(who, context)).root(
				async (ctx) => fn(await ctx.get(LibraryKind.contract, { workspace: pi, thing: library }), ctx),
				context,
			);
		const parentOf = (workspace: WorkspaceId, who: PagePerson): Promise<WorkspaceId> =>
			on().host.root(
				async (ctx) => {
					const info = withTicks(await ctx.get(Workspace, { workspace }), "present")!.info.value;
					assert.ok(info.present && info.parent !== null);
					return info.parent;
				},
				context,
				{ principal: who },
			);
		const move = (workspace: WorkspaceId, from: WorkspaceId, who: PagePerson) =>
			on().host.root(
				async (ctx) => (await ctx.get(Workspace, { workspace: from })).moveWorkspace!({ workspace, to: pi }, ctx),
				context,
				{ principal: who },
			);
		/** What session `session` says to `who`, once it holds `words`. */
		const transcript = async (who: PagePerson, session: WorkspaceId, words: string): Promise<string> =>
			(await on().client(who, context)).root(async (ctx) => {
				const list = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
				const [row] = (await until(list.list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
				const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
				const main = (await until(agent.main!, (key) => key !== null, within("main", ctx)))!;
				const feed = await ctx.get(AgentConversation, { session: sessionOf(session), conversation: main });
				const { view } = withTicks(feed, "read")!;
				return JSON.stringify(await until(view, (now) => JSON.stringify(now)?.includes(words), within(words, ctx)));
			}, context);
		// The sessions of the chats a store of before names: made here, as its Pi had them.
		const post = await as(owner, async (held, ctx) => (await held.savePost!({ markdown: "# X" }, ctx)).post);
		const chatOf = async (who: PagePerson) => {
			const chat = await as(who, (held, ctx) => held.openChat!({ post, model, explain: PASSAGE }, ctx));
			assert.ok(chat.kind === "open" && chat.sent);
			await transcript(who, chat.session, "Trước.");
			const place = await parentOf(chat.session, who);
			// 0.2.0 made them beside the library.
			if (version === "0.2.0") await move(chat.session, place, who);
			return { chat: chat.session, place };
		};
		const none = { chat: "" as WorkspaceId, place: "" as WorkspaceId };
		const [mine, anns] = has(version, "0.2.0") ? [await chatOf(owner), await chatOf(ann)] : [none, none];
		await first.stop(context);
		const names = {
			...{ library, owner: owner.person, ann: ann.person, folder },
			...{ ownerChat: mine.chat, ownerPlace: mine.place, annChat: anns.chat, annPlace: anns.place },
		};
		putTables(first.dataDir, await storeOfVersion(version, names));
		now = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER], dataDir: first.dataDir }, context);
		return {
			...{ now, pi, library, owner, ann, model, folder },
			...{ mine, anns, as, parentOf, move, transcript, close },
		};
	} catch (error) {
		await close();
		throw error;
	}
}

describe("a store of an older version", () => {
	for (const version of VERSIONS)
		it(`${version}: keeps every post with its picture, tags and marks, and serves the holders before`, async () => {
			const { now, pi, library, owner, folder, as, close } = await opened(version);
			try {
				await as(owner, async (held, ctx) => {
					const count = has(version, "0.5.0") ? 3 : 2;
					const { rows } = await until(held.posts!, ({ rows }) => rows.length === count, within("the posts", ctx));
					const { post } = (await held.findByUrl!({ url: "http://www.blog.example/a/" }, ctx)) as { post: never };
					const row = rows.find((one) => one.post === post)!;
					const { rows: topics } = await until(held.topics!, () => true, ctx);
					const topicName = (topic: string) => topics.find((one) => one.topic === topic)?.name ?? "";
					const shelved = has(version, "0.3.1");
					const language = has(version, "0.5.0") ? "en" : "vi";
					assert.deepEqual(
						{ ...row, topic: topicName(row.topic) },
						{
							...{ post, title: "Bài cũ", author: "Ann Lee", site: "x.com" },
							...{ sourceUrl: "https://x.com/example/status/1", alternateUrls: ["https://blog.example/a"] },
							...{ docUrl: "", publishedAt: "2020-01-02", tags: ["cũ"], images: 1, cover: true, language },
							missing: [{ path: "images/b.png", why: "notFound" }],
							...{ savedAt: row.savedAt, updatedAt: row.savedAt },
							...{ topic: shelved ? "Đời sống" : "", summary: shelved ? "Một câu." : "" },
							translatedAt: has(version, "0.6.0") ? "2025-03-04" : dayAt(row.savedAt),
						},
					);
					if (shelved) assert.equal(topicName(rows.find(({ title }) => title === "Lạ")!.topic), "AI");
					assert.equal((await held.readPost!({ post }, ctx)).markdown, OLD_TEXT);
					const picture = await held.readImage!({ post, path: "images/a.png" }, ctx);
					assert.equal(picture.base64, PNG.toString("base64"));
					const cover = await held.readCover!({ post }, ctx);
					assert.deepEqual(
						[cover.cover?.mime, cover.from],
						shelved ? ["image/webp", null] : [undefined, "images/a.png"],
					);
					await until(held.readPosts!, ({ rows }) => rows[0]?.post === post, within("the mark", ctx));
					// Counted and folded by this version's rules: a kana's mark counts.
					const { rows: lengths } = await until(held.lengths!, ({ rows }) => rows.length === count, ctx);
					assert.equal(lengths.find((one) => one.post === post)!.words, 8);
					const hits = async (query: string) => (await held.search!({ query }, ctx)).length;
					assert.deepEqual([await hits("bo nho"), await hits("が"), await hits("か")], [1, 1, 0]);

					const settings = await until(held.settings!, ({ language }) => language !== "", within("settings", ctx));
					const known = await ctx.get(KnownTexts, {});
					if (has(version, "0.5.0")) {
						assert.deepEqual(settings, { language: "ja", notes: "Ngắn.", folder: "~/Documents/blogs" });
						assert.equal(await until(known.texts, () => true, ctx), "");
					} else {
						// A library from before there was a choice goes on in Vietnamese by itself.
						assert.deepEqual(settings, { language: "vi", notes: "", folder: "~/Documents/blogs" });
						await until(known.texts, (texts) => texts === "vi", within("its texts", ctx));
						const status = (await held.previewImport!({ folder }, ctx)).entries[0]!.status;
						assert.equal(status, shelved ? "same" : "changed", "its topic and summary are news to an older one");
					}

					// A second language is a post of its own; the one there is found in its own alone.
					const save = { markdown: "# A\n\n字", sourceUrl: "https://blog.example/a" };
					assert.equal((await held.savePost!({ ...save, language: "ko" }, ctx)).status, "saved");
					assert.equal((await held.savePost!({ ...save, language }, ctx)).post, post);
					await held.changeFacts!({ changes: [{ post, translatedAt: "2025-03-05" }] }, ctx);

					// Pages and workers from before go on, with the rows and answers they know.
					for (const kind of [LibraryKindV1, LibraryKindV2, LibraryKindV3, LibraryKindV4]) {
						const older = await ctx.get(kind.contract, { workspace: pi, thing: library });
						const { rows } = await until(older.posts!, ({ rows }) => rows.length > 1, within("theirs", ctx));
						const news = ["topic", "language", "translatedAt"].filter((name) => name in rows[0]!);
						assert.deepEqual(
							news,
							kind === LibraryKindV4 ? ["topic", "language"] : kind === LibraryKindV3 ? ["topic"] : [],
						);
						const saved = await older.savePost!({ markdown: "# Mới\n\nchữ" }, ctx);
						const answer = ["images", "missing", "post", "status"];
						const now =
							kind === LibraryKindV1 || kind === LibraryKindV2 ? answer : [...answer, "newTopic", "topic"];
						assert.deepEqual(Object.keys(saved).sort(), now.sort());
						assert.equal((await older.readPost!({ post: saved.post }, ctx)).row.title, "Mới");
					}
					assert.equal((await held.readPost!({ post }, ctx)).row.translatedAt, "2025-03-05");
				});
				assert.deepEqual(now.errors, []);
			} finally {
				await close();
			}
		});

	it("0.1.0, before there were chats, takes one", async () => {
		const { now, owner, model, as, close } = await opened("0.1.0");
		try {
			await as(owner, async (held, ctx) => {
				const { post } = await held.findByUrl!({ url: "https://blog.example/a" }, ctx);
				assert.equal((await held.openChat!({ post: post!, model }, ctx)).kind, "open");
			});
			assert.deepEqual(now.errors, []);
		} finally {
			await close();
		}
	});

	it("0.2.0 keeps each chat, moved in with its history, or left where its reader may not move it", async () => {
		const { now, pi, owner, ann, mine, anns, as, parentOf, move, transcript, close } = await opened("0.2.0");
		try {
			const chat = (who: PagePerson) =>
				as(who, async (held, ctx) => {
					const { post } = await held.findByUrl!({ url: "https://blog.example/a" }, ctx);
					const opened = await held.openChat!({ post: post!, explain: PASSAGE }, ctx);
					assert.ok(opened.kind === "open" && opened.sent);
					return opened.session;
				});
			await as(owner, (held, ctx) => until(held.posts!, ({ rows }) => rows.length > 1, within("the posts", ctx)));
			assert.equal(await parentOf(mine.chat, owner), pi, "nothing moves until it is opened");
			assert.equal(await chat(owner), mine.chat, "the same chat");
			const place = await parentOf(mine.chat, owner);
			assert.notEqual(place, pi);
			assert.ok((await transcript(owner, mine.chat, "Sau.")).includes("Trước."), "its history with it");

			// Taken out by its reader afterwards, it stays out.
			await move(mine.chat, place, owner);
			assert.equal(await chat(owner), mine.chat);
			assert.equal(await parentOf(mine.chat, owner), pi);

			// Ann may no longer move anything at Global, nor make a session there: her chat goes on where it is.
			await now.host.root(
				async (ctx) => {
					const party = { kind: "person", person: ann.person } as const;
					await (await ctx.get(Workspace, { workspace: pi })).setRole!({ party, role: "participant" }, ctx);
				},
				context,
				{ principal: owner },
			);
			assert.equal(await chat(ann), anns.chat);
			assert.equal(await parentOf(anns.chat, ann), pi);
			await transcript(ann, anns.chat, "Sau.");
			assert.deepEqual(now.errors, []);
		} finally {
			await close();
		}
	});

	for (const version of VERSIONS.filter((one) => has(one, "0.2.1")))
		it(`${version} keeps each chat in its place`, async () => {
			const { now, owner, mine, as, parentOf, close } = await opened(version);
			try {
				const chat = await as(owner, async (held, ctx) => {
					const { post } = await held.findByUrl!({ url: "https://blog.example/a" }, ctx);
					return held.openChat!({ post: post! }, ctx);
				});
				assert.ok(chat.kind === "open");
				assert.equal(chat.session, mine.chat);
				assert.equal(await parentOf(mine.chat, owner), mine.place);
				assert.deepEqual(now.errors, []);
			} finally {
				await close();
			}
		});
});
