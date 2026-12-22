// Topics, summaries and covers on a real server: who may do what, one topic per name, what becomes of a topic's posts,
// a topic and summary carried by an export and an import, and a cover made by a page.
import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner as machineOwner,
	type PagePerson,
	person,
	refused,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type LibraryId, LibraryKind, type PostId } from "../contract.ts";
import { inOrder } from "../shelves.ts";
import { emptyFolder, PNG, postIn } from "./fixtures.ts";
import { pluginCopy } from "./plugin-copy.ts";

let plugin: string;
let t: TestServer;
let pi: WorkspaceId;
let library: LibraryId;
let owner: PagePerson;
let folder: string;

before(async () => {
	plugin = await pluginCopy();
});
after(() => rm(dirname(plugin), { recursive: true, force: true }));

async function found(on: TestServer) {
	owner = await machineOwner(on, context);
	await on.host.root(async (ctx) => {
		const one = await ctx.get(OneThing, { kind: LibraryKind.name });
		library = (await until(one.thing, (thing) => thing !== "", within("the library", ctx))) as LibraryId; // its one thing
		pi = await (await ctx.get(Things, {})).pi({}, ctx);
	}, context);
}

type Library = Reference<typeof LibraryKind.contract>;

async function as<T>(
	who: PagePerson,
	fn: (held: Library, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	on: TestServer = t,
): Promise<T> {
	return (await on.client(who, context)).root(
		async (ctx) => fn(await ctx.get(LibraryKind.contract, { workspace: pi, thing: library }), ctx),
		context,
	);
}

/** The topics' names in order, each with its posts' titles, once `ready` says so of them. */
async function shelves(held: Library, ctx: Ctx<PiRoamPrincipal>): Promise<Record<string, string[]>> {
	const { rows: topics } = await until(held.topics!, () => true, ctx);
	const { rows } = await until(held.posts!, () => true, ctx);
	const of = (topic: string) =>
		rows
			.filter((row) => row.topic === topic)
			.map((row) => row.title)
			.sort();
	const none = of("");
	return {
		...Object.fromEntries(inOrder(topics, rows).map(({ topic, name }) => [name, of(topic)])),
		...(none.length === 0 ? {} : { "": none }),
	};
}

/** Waits until `shelves` are `wanted`, their order too. */
async function shelved(held: Library, wanted: Record<string, string[]>, ctx: Ctx<PiRoamPrincipal>) {
	const until = Date.now() + 5000;
	for (;;) {
		const now = await shelves(held, ctx);
		if (JSON.stringify(now) === JSON.stringify(wanted) || Date.now() > until) return assert.deepEqual(now, wanted);
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

describe("topics", () => {
	beforeEach(async () => {
		t = await testServer({ plugins: [plugin] }, context);
		await found(t);
		folder = await emptyFolder();
	});
	afterEach(async () => {
		await t.close(context);
		await rm(folder, { recursive: true, force: true });
	});

	const save = (held: Library, title: string, topic: string, ctx: Ctx<PiRoamPrincipal>) =>
		held.savePost!({ markdown: `# ${title}\n\nchữ`, sourceUrl: `https://b.example/${title}`, topic }, ctx);

	it("are one per name whatever its case and marks, also when two saves make it at once", async () => {
		await as(owner, async (held, ctx) => {
			const made = await Promise.all([save(held, "a", " Cuộc  sống ", ctx), save(held, "b", "CUOC SONG", ctx)]);
			assert.equal(made.filter(({ newTopic }) => newTopic).length, 1);
			assert.equal(made[0]!.topic, made[1]!.topic);
			const again = await held.addTopic!({ name: "cuộc sống" }, ctx);
			assert.equal(again.made, false);
			await refused(held.addTopic!({ name: "  " }, ctx), "invalid", "noTopicName");
			assert.equal((await until(held.topics!, ({ rows }) => rows.length > 0, ctx)).rows.length, 1);
		});
	});

	it("are renamed, ordered, merged and removed, their posts staying in the library", async () => {
		await as(owner, async (held, ctx) => {
			for (const [title, topic] of [
				["a", "AI"],
				["b", "Rust"],
				["c", "Engineering"],
				["d", "Kinh doanh"],
			] as const)
				await save(held, title, topic, ctx);
			const { rows } = await until(held.topics!, ({ rows }) => rows.length === 4, ctx);
			const [ai, rust, engineering, business] = rows.map(({ topic }) => topic);
			await held.orderTopics!({ topics: [business!, rust!, engineering!, ai!] }, ctx);
			await shelved(held, { "Kinh doanh": ["d"], Rust: ["b"], Engineering: ["c"], AI: ["a"] }, ctx);
			await held.mergeTopic!({ topic: rust!, into: engineering! }, ctx);
			await shelved(held, { "Kinh doanh": ["d"], Engineering: ["b", "c"], AI: ["a"] }, ctx);
			await refused(held.renameTopic!({ topic: ai!, name: "engineering" }, ctx), "invalid", "topicThere");
			await refused(held.renameTopic!({ topic: rust!, name: "x" }, ctx), "invalid", "noTopic");
			await held.renameTopic!({ topic: ai!, name: "ai" }, ctx);
			await held.removeTopic!({ topic: business! }, ctx);
			await shelved(held, { Engineering: ["b", "c"], ai: ["a"], "": ["d"] }, ctx);
			// One made since has no place of its own: after those placed. Sent back, none has one.
			await save(held, "e", "Product", ctx);
			const placed = async () => (await until(held.topics!, () => true, ctx)).rows.map(({ placed }) => placed);
			await until(held.topics!, ({ rows }) => rows.length === 3, ctx);
			assert.deepEqual((await placed()).sort(), [false, true, true]);
			await held.orderTopics!({ topics: [] }, ctx);
			await until(held.topics!, ({ rows }) => rows.every(({ placed }) => !placed), within("no places", ctx));
		});
	});

	it("are set by who may write, arranged by who may edit; many posts change together or not at all", async () => {
		const pa = await person(t, { name: "Pa", in: [pi], role: "participant" }, context);
		const vi = await person(t, { name: "Vi", in: [pi], role: "viewer" }, context);
		const [a, b] = await as(pa, async (held, ctx) => {
			assert.equal(held.renameTopic, undefined);
			assert.equal(held.removeTopic, undefined);
			const posts = [(await save(held, "a", "", ctx)).post, (await save(held, "b", "AI", ctx)).post];
			const changes = [{ post: posts[0]!, topic: "ai", summary: " Một\ncâu. " }];
			assert.deepEqual(await held.changeFacts!({ changes }, ctx), { newTopics: [] });
			await refused(
				held.changeFacts!({ changes: [{ post: posts[1]!, topic: "Lạ" }, { post: "x" as PostId }] }, ctx),
				"invalid",
				"noPost",
			);
			await shelved(held, { AI: ["a", "b"] }, ctx);
			return posts;
		});
		await as(vi, async (held, ctx) => {
			assert.deepEqual([held.changeFacts, held.addTopic, held.keepCover], [undefined, undefined, undefined]);
			const { row } = await held.readPost!({ post: a! }, ctx);
			assert.equal(row.summary, "Một câu.");
			assert.equal((await held.search!({ query: "mot cau" }, ctx)).length, 1, "found by its summary");
			assert.equal((await held.search!({ query: "ai" }, ctx)).length, 2, "and by its topic");
		});
		await as(pa, async (held, ctx) => {
			await held.changeFacts!({ changes: [{ post: b!, topic: "" }] }, ctx);
			await shelved(held, { AI: ["a"], "": ["b"] }, ctx);
			// Saved anew without a word about them, a post keeps its topic and summary.
			const args = { markdown: "# a\n\nmới", sourceUrl: "https://b.example/a", replace: true };
			assert.deepEqual((await held.savePost!(args, ctx)).topic, "AI");
			assert.equal((await held.readPost!({ post: a! }, ctx)).row.summary, "Một câu.");
		});
	});

	it("travel in meta.json; files without them wipe nothing and are the same posts", async () => {
		const out = join(folder, "xuat");
		const source = join(folder, "nguon");
		await postIn(source, "a", "# A\n\nchữ", { source_url: "https://b.example/a", published_at: "2024-01-01" });
		await as(owner, async (held, ctx) => {
			await held.runImport!({ folder: source, update: false }, ctx);
			const post = (await held.findByUrl!({ url: "https://b.example/a" }, ctx)).post!;
			await held.changeFacts!({ changes: [{ post, topic: "AI", summary: "Tóm tắt." }] }, ctx);
			const status = async (at: string) => (await held.previewImport!({ folder: at }, ctx)).entries[0]!.status;
			assert.equal(await status(source), "same");
			assert.equal((await held.runImport!({ folder: source, update: true }, ctx)).skipped, 1);
			await held.exportPosts!({ folder: out }, ctx);
			const file = join(out, "a/meta.json");
			const meta = JSON.parse(await readFile(file, "utf8"));
			assert.deepEqual([meta.topic, meta.summary], ["AI", "Tóm tắt."]);
			assert.equal(await status(out), "same");
			await writeFile(join(source, "a/index.md"), "# A\n\nmới");
			assert.equal((await held.runImport!({ folder: source, update: true }, ctx)).updated, 1);
			await shelved(held, { AI: ["A"] }, ctx);
			assert.equal((await held.readPost!({ post }, ctx)).row.summary, "Tóm tắt.");
			await writeFile(join(source, "a/meta.json"), JSON.stringify({ ...meta, topic: "Cuộc sống" }));
			assert.equal(await status(source), "changed", "another topic in the file is a change");
			await held.runImport!({ folder: source, update: true }, ctx);
			await shelved(held, { AI: [], "Cuộc sống": ["A"] }, ctx);
		});
	});

	it("a cover is made once from the first picture named, and anew when the post is saved anew", async () => {
		const webp = Buffer.concat([Buffer.from("RIFF\x04\0\0\0WEBP"), Buffer.alloc(8)]).toString("base64");
		await postIn(folder, "a", "# A\n\n![mất](images/0.png)\n\n![b](images/b.png)\n\n![a](images/a.png)", undefined, {
			"images/a.png": PNG,
			"images/b.png": PNG,
		});
		await as(owner, async (held, ctx) => {
			await held.runImport!({ folder, update: false }, ctx);
			const row = (await until(held.posts!, ({ rows }) => rows.length === 1, ctx)).rows[0]!;
			const { post, updatedAt } = row;
			assert.equal(row.cover, true);
			assert.deepEqual(await held.readCover!({ post }, ctx), { cover: null, from: "images/b.png", updatedAt });
			const script = Buffer.from("<script>").toString("base64");
			await refused(
				held.keepCover!({ post, updatedAt, cover: { mime: "image/webp", base64: script } }, ctx),
				"invalid",
				"badCover",
			);
			const cover = { mime: "image/webp", base64: webp };
			await held.keepCover!({ post, updatedAt: 1 as typeof updatedAt, cover }, ctx);
			assert.equal((await held.readCover!({ post }, ctx)).cover, null, "one of an older text isn't kept");
			await held.keepCover!({ post, updatedAt, cover }, ctx);
			assert.deepEqual(await held.readCover!({ post }, ctx), { cover, from: null, updatedAt });
			await held.keepCover!({ post, updatedAt, cover: null }, ctx);
			await until(held.posts!, ({ rows }) => rows[0]?.cover === false, within("no cover", ctx));
			await held.savePost!({ file: join(folder, "a/index.md"), title: "B" }, ctx);
			await writeFile(join(folder, "a/index.md"), "# A\n\n![a](images/a.png)");
			await held.runImport!({ folder, update: true }, ctx);
			assert.equal((await held.readCover!({ post }, ctx)).from, "images/a.png");
		});
	});
});
