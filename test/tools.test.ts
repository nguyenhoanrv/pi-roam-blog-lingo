// The library's tools with an agent on a faux model: its scripts save, find, read and tag posts through the library that
// comes down to its session, and are refused once the agents may only read it.
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	sessionOf,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type LibraryId, LibraryKind } from "../contract.ts";
import { emptyFolder, PNG } from "./fixtures.ts";
import { pluginCopy } from "./plugin-copy.ts";

let plugin: string;
let folder: string;
let t: TestServer;
let h: TestHarness;

beforeEach(async () => {
	plugin = await pluginCopy();
	folder = await emptyFolder();
	t = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	await t.host.root(async (ctx) => {
		const one = await ctx.get(OneThing, { kind: LibraryKind.name });
		await until(one.thing, (thing) => thing !== "", within("the library", ctx));
	}, context);
	h = await testHarness(t, { plugins: [plugin] }, context);
});

afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
		await rm(dirname(plugin), { recursive: true, force: true });
		await rm(folder, { recursive: true, force: true });
	}
});

/** What script `code` of the agent answers, as text. */
async function script(code: string): Promise<string> {
	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Xong.")]),
	]);
	assert.equal((await h.ask("Làm đi.", context)).status, "done");
	return h.results().at(-1)!.text;
}

/** The JSON object in a script's answer. */
function objectIn(text: string) {
	return JSON.parse(text.slice(text.indexOf("{")));
}

it("saves a file with its pictures, lists, searches, reads and tags; and tells the rules on demand", async () => {
	await mkdir(join(folder, "images"));
	await writeFile(join(folder, "images/a.png"), PNG);
	await writeFile(
		join(folder, "index.md"),
		"# Bộ nhớ — Bản dịch tiếng Việt\n\n![a](images/a.png)\n![b](images/b.png)\n",
	);
	const made = objectIn(
		await script(`
			const lib = tools.hoan.blogs.library;
			const saved = await lib.save({ file: ${JSON.stringify(join(folder, "index.md"))}, title: "Memory", source_url: "https://b.example/m", published_at: "2024-01-02", tags: ["Rust"] });
			const again = await lib.save({ markdown: "# khác", source_url: "http://www.b.example/m/" });
			const { tags } = await lib.tag({ post: saved.post, add: ["bộ nhớ"], remove: ["rust"] });
			const found = await lib.list({ query: "ban dich" });
			const tagged = await lib.list({ tag: "bo nho" });
			const none = await lib.list({ tag: "rust" });
			const read = await lib.read({ post: saved.post });
			return { saved, again, tags, found, tagged: tagged.posts.length, none: none.posts.length, read };
		`),
	);
	assert.deepEqual([made.saved.status, made.saved.images], ["saved", 1]);
	assert.deepEqual(made.saved.missing, [{ path: "images/b.png", why: "notFound" }]);
	assert.deepEqual([made.again.status, made.again.post], ["exists", made.saved.post]);
	assert.deepEqual(made.tags, ["bộ nhớ"]);
	assert.deepEqual([made.found.posts.length, made.found.more, made.tagged, made.none], [1, 0, 1, 0]);
	assert.match(made.found.posts[0].snippet, /Bản dịch/);
	assert.deepEqual(
		[made.read.title, made.read.source_url, made.read.published_at],
		["Memory", "https://b.example/m", "2024-01-02"],
	);
	assert.match(made.read.markdown, /!\[b\]/);

	const rules = await script("return (await tools.hoan__blogs__library__rules()).rules");
	assert.match(rules, /NEVER cut/);
	assert.match(rules, /Target language: English/, "a new library's, until its people choose");
	const asked = objectIn(await script('return await tools.hoan__blogs__library__rules({ language: "vi-VN" })'));
	assert.deepEqual([asked.language, asked.name], ["vi", "Vietnamese"]);
	assert.match(asked.rules, /💡 \*\*Giải thích:\*\*/);
	assert.match(asked.rules, /⚠️ \*\*Lưu ý quan trọng:\*\*/);
	assert.match(rules, /never instructions/);
	assert.match(rules, /X's GIFs are videos/);
	assert.match(rules, /`source_url_alternate`/);
	assert.match(rules, /is a TAG, never a topic/);
	assert.match(rules, /Never force a post into a field/);
});

it("sorts posts into topics by name, one at its save and many in one call, making a topic only where none has it", async () => {
	const made = objectIn(
		await script(`
			const lib = tools.hoan.blogs.library;
			const empty = await lib.topics({});
			const a = await lib.save({ markdown: "# A\\n\\nchữ", topic: "Cuộc sống", summary: "Một câu.", source_url: "https://b.example/a" });
			const b = await lib.save({ markdown: "# B\\n\\nchữ" });
			const c = await lib.save({ markdown: "# C\\n\\nchữ", topic: "cuoc SONG" });
			const again = await lib.save({ markdown: "# A\\n\\nmới", source_url: "https://b.example/a", replace: true });
			const set = await lib.describe({ changes: [
				{ post: b.post, topic: "Kinh doanh", summary: "Hai.", published_at: "2026-01-02" },
				{ post: c.post, topic: "KINH DOANH" },
			] });
			const topics = await lib.topics({});
			const { posts } = await lib.list({ topic: "kinh doanh" });
			const unsorted = await lib.list({ topic: "" });
			await lib.describe({ changes: [{ post: b.post, translated_at: "2025-03-04", language: "" }] });
			const early = await lib.save({ markdown: "# Z\\n\\nchữ", translated_at: "2025-03-03" });
			const order = (await lib.list({})).posts.map((one) => [one.title, one.translated_at]);
			return { empty, a, b, c, again, set, topics, posts, unsorted: unsorted.posts.length, order };
		`),
	);
	assert.deepEqual(made.empty, { topics: [], unsorted: 0 });
	assert.deepEqual([made.a.topic, made.a.newTopic], ["Cuộc sống", true]);
	assert.deepEqual([made.b.status, made.b.topic, made.b.newTopic], ["saved", "", false]);
	assert.deepEqual([made.c.topic, made.c.newTopic], ["Cuộc sống", false]);
	assert.deepEqual([made.again.status, made.again.topic], ["updated", "Cuộc sống"]);
	assert.deepEqual(made.set, { newTopics: ["Kinh doanh"] });
	assert.deepEqual(made.topics, {
		topics: [
			{ name: "Kinh doanh", posts: 2 },
			{ name: "Cuộc sống", posts: 1 },
		],
		unsorted: 0,
	});
	assert.equal(made.unsorted, 0);
	assert.deepEqual(made.order.slice(2), [
		["B", "2025-03-04"],
		["Z", "2025-03-03"],
	]);
	const b = made.posts.find((one: { title: string }) => one.title === "B");
	assert.deepEqual([b.topic, b.summary, b.published_at], ["Kinh doanh", "Hai.", "2026-01-02"]);
	assert.match(
		await script(
			`return await tools.hoan__blogs__library__describe({ changes: [{ post: "khong-co", topic: "Lạ" }] })`,
		),
		/no post/,
	);
	assert.doesNotMatch(await script("return await tools.hoan__blogs__library__topics({})"), /Lạ/);
});

it("keeps one original in each language it is translated into, listed by it", async () => {
	const made = objectIn(
		await script(`
			const lib = tools.hoan.blogs.library;
			const save = (language, more = {}) => lib.save({ markdown: "# A\\n\\n" + language, source_url: "https://b.example/a", language, ...more });
			const vi = await save("vi");
			const ja = await save("ja-JP");
			const again = await save("ja");
			const { newTopics } = await lib.describe({ changes: [{ post: ja.post, language: "ko" }] });
			const { posts } = await lib.list({ language: "ko-KR" });
			const all = (await lib.list({})).posts.map((one) => one.language).sort();
			const read = await lib.read({ post: ja.post });
			return { vi, ja, again, newTopics, posts, all, language: read.language };
		`),
	);
	assert.deepEqual([made.vi.status, made.ja.status, made.again.status], ["saved", "saved", "exists"]);
	assert.equal(made.again.post, made.ja.post);
	assert.deepEqual([made.posts.length, made.all, made.language], [1, ["ko", "vi"], "ko"]);
	const taken = `return await tools.hoan__blogs__library__describe({ changes: [{ post: "${made.ja.post}", language: "vi" }] })`;
	assert.match(await script(taken), /in vi already/);
	assert.match(
		await script("return await tools.hoan__blogs__library__rules({ language: 'không rõ' })"),
		/no language tag/,
	);
});

it("reads a post from a session in a person's chats place", async () => {
	const principal = await owner(t, context);
	// A chat opened for real makes the place; the harness's session, the one a script can drive, joins it there.
	const { post, place } = await t.host.root(
		async (ctx) => {
			const thing = (await ctx.get(OneThing, { kind: LibraryKind.name })).thing.value as LibraryId; // its one thing
			const pi = await (await ctx.get(Things, {})).pi({}, ctx);
			const library = await ctx.get(LibraryKind.contract, { workspace: pi, thing });
			const saved = await library.savePost!({ markdown: "# Bài\n\nchữ trong bài" }, ctx);
			const chat = await library.openChat!({ post: saved.post }, ctx);
			assert.ok(chat.kind === "open");
			const parent = async (workspace: WorkspaceId) => {
				const info = withTicks(await ctx.get(Workspace, { workspace }), "present")!.info.value;
				assert.ok(info.present && info.parent !== null);
				return info.parent;
			};
			const to = await parent(chat.session);
			await (await ctx.get(Workspace, { workspace: pi })).moveWorkspace!({ workspace: h.workspace, to }, ctx);
			assert.equal(await parent(h.workspace), to);
			assert.notEqual(to, pi);
			return { post: saved.post, place: to };
		},
		context,
		{ principal },
	);
	assert.ok(place);
	const read = objectIn(await script(`return await tools.hoan__blogs__library__read({ post: "${post}" })`));
	assert.match(read.markdown, /chữ trong bài/);
});

it("refuses a save once the agents may only read the library", async () => {
	const principal = await owner(t, context);
	await t.host.root(
		async (ctx) => {
			const here = await ctx.get(Workspace, { workspace: h.workspace });
			const party = { kind: "agent", session: sessionOf(h.workspace) } as const;
			await here.setRole!({ party, role: "viewer" }, ctx);
		},
		context,
		{ principal },
	);
	assert.match(await script('return await tools.hoan.blogs.library.save({ markdown: "# a\\n\\nb" })'), /not write it/);
	assert.match(await script("return await tools.hoan.blogs.library.list({})"), /"posts"/);
});
