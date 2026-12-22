// Posts in many languages on a real server: one original once in each, what a library is set to and who sets it, a language
// carried by files and by files that say none.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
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
import { KnownTexts, type LibraryId, LibraryKind } from "../contract.ts";
import { emptyFolder, postIn } from "./fixtures.ts";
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

describe("a library's languages", () => {
	beforeEach(async () => {
		t = await testServer({ plugins: [plugin] }, context);
		await found(t);
		folder = await emptyFolder();
	});
	afterEach(async () => {
		await t.close(context);
		await rm(folder, { recursive: true, force: true });
	});

	const URL_A = "https://b.example/a";

	it("keep one post of an original in each, found by its address in the one asked", async () => {
		await as(owner, async (held, ctx) => {
			const save = (language: string | undefined, text: string, replace = false) =>
				held.savePost!(
					{ markdown: `# A\n\n${text}`, sourceUrl: URL_A, replace, ...(language && { language }) },
					ctx,
				);
			const vi = await save("vi", "chữ");
			const [ja, twice] = await Promise.all([save("ja", "字"), save("ja-JP", "字")]);
			assert.notEqual(ja.post, vi.post);
			assert.equal(twice.post, ja.post, "one language however written, also at once");
			// The first post's language is the library's: a save that says none is in it.
			assert.deepEqual(
				[(await save(undefined, "mới")).status, (await save(undefined, "mới")).post],
				["exists", vi.post],
			);
			await save("ja", "字字", true);
			assert.match((await held.readPost!({ post: vi.post }, ctx)).markdown, /chữ/, "the other one is as it was");
			const at = async (language?: string) =>
				(await held.findByUrl!({ url: `${URL_A}?utm_source=x`, ...(language && { language }) }, ctx)).post;
			assert.deepEqual([await at(), await at("ja"), await at("ko")], [vi.post, ja.post, null]);
			await held.removePost!({ post: vi.post }, ctx);
			assert.deepEqual([await at(), await at("vi")], [ja.post, null]);
			await refused(save("không rõ", "x"), "invalid", "badLanguage");
		});
	});

	it("are set, with notes for the agents, by who may edit", async () => {
		const pa = await person(t, { name: "Pa", in: [pi], role: "participant" }, context);
		await as(pa, async (held) => assert.equal(held.changeSettings, undefined));
		await as(owner, async (held, ctx) => {
			assert.deepEqual(await until(held.settings!, () => true, ctx), {
				language: "",
				notes: "",
				folder: "~/Documents/blogs",
			});
			await held.changeSettings!({ language: "pt-br", notes: "  Você.\n" }, ctx);
			const now = await until(held.settings!, ({ language }) => language !== "", ctx);
			assert.deepEqual([now.language, now.notes], ["pt", "Você."]);
			const { post } = await held.savePost!({ markdown: "# A\n\ntexto" }, ctx);
			assert.equal((await held.readPost!({ post }, ctx)).row.language, "pt");
			await refused(held.changeSettings!({ notes: "a".repeat(4001) }, ctx), "invalid");
		});
	});

	it("travel in meta.json; a file that says none is the post there, whatever the library is set to since", async () => {
		await postIn(folder, "vi", "# A\n\nchữ", { source_url: URL_A });
		await postIn(folder, "ja", "# A\n\n字", { source_url: URL_A, language: "ja-JP" });
		await postIn(folder, "ar", "# B\n\nنص", { source_url: "https://b.example/b", language: "Arabic!" });
		const out = join(folder, "../", `${folder.split("/").at(-1)}-out`);
		try {
			await as(owner, async (held, ctx) => {
				const preview = async (at: string) =>
					(await held.previewImport!({ folder: at, language: "vi" }, ctx)).entries.map(({ status }) => status);
				assert.deepEqual(await preview(folder), ["new", "new", "new"], "another language is no repeat");
				assert.equal((await held.runImport!({ folder, update: false, language: "vi" }, ctx)).imported, 3);
				const { rows } = await until(held.posts!, ({ rows }) => rows.length === 3, ctx);
				assert.deepEqual(rows.map(({ title, language }) => `${title} ${language}`).sort(), [
					"A ja",
					"A vi",
					"B vi",
				]);
				await held.changeSettings!({ language: "en" }, ctx);
				assert.deepEqual(await preview(folder), ["same", "same", "same"]);
				await held.exportPosts!({ folder: out }, ctx);
				assert.deepEqual(await preview(out), ["same", "same", "same"]);
			});
		} finally {
			await rm(out, { recursive: true, force: true });
		}
	});

	it("are searched in every script, without its marks or its spaces", async () => {
		await as(owner, async (held, ctx) => {
			const save = async (language: string, title: string, text: string) =>
				(await held.savePost!({ markdown: `# ${title}\n\n${text}`, language }, ctx)).post;
			const ja = await save("ja", "小さい船", "この船は湖の上をゆっくり進みます。");
			const ar = await save("ar", "قارب", "كَانَ القَارِبُ صَغِيرًا جِدًّا.");
			const th = await save("th", "เรือ", "เรือลำเล็กลอยอยู่กลางทะเลสาบ");
			const de = await save("de", "Boot", "Das Boot fährt über die Straße.");
			const found = async (query: string) => (await held.search!({ query }, ctx)).map(({ post }) => post);
			assert.deepEqual(await found("湖の船"), [ja]);
			assert.deepEqual(await found("صغيرا"), [ar]);
			assert.deepEqual(await found("ทะเลสาบ"), [th]);
			assert.deepEqual(await found("strasse fahrt"), [de]);
			assert.match((await held.search!({ query: "strasse" }, ctx))[0]!.snippet, /Straße/);
		});
	});

	it("leave the plugin's own texts to follow a new Pi", async () => {
		await as(owner, async (held, ctx) => {
			await held.savePost!({ markdown: "# A\n\nchữ", language: "vi" }, ctx);
			const known = await ctx.get(KnownTexts, {});
			assert.equal(await until(known.texts, () => true, ctx), "");
		});
	});
});
