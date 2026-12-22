// The day a post was translated on a real server: today, the day a file or a caller says, or the day it had.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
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
	refused,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type LibraryId, LibraryKind } from "../contract.ts";
import { dayAt } from "../dates.ts";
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

const dayOf = async (held: Library, post: string, ctx: Ctx<PiRoamPrincipal>) =>
	(await held.readPost!({ post: post as Parameters<NonNullable<Library["readPost"]>>[0]["post"] }, ctx)).row
		.translatedAt;

describe("the day a post was translated", () => {
	beforeEach(async () => {
		t = await testServer({ plugins: [plugin] }, context);
		await found(t);
		folder = await emptyFolder();
	});
	afterEach(async () => {
		await t.close(context);
		await rm(folder, { recursive: true, force: true });
	});

	it("is today or the one said, and stays when the post is saved anew", async () => {
		await as(owner, async (held, ctx) => {
			const save = { markdown: "# A\n\nchữ", sourceUrl: "https://b.example/a" };
			const { post } = await held.savePost!(save, ctx);
			assert.equal(await dayOf(held, post, ctx), dayAt(Date.now()));
			await held.changeFacts!({ changes: [{ post, translatedAt: "2025-03-04" }] }, ctx);
			await held.savePost!({ ...save, markdown: "# A\n\nmới", replace: true }, ctx);
			assert.equal(await dayOf(held, post, ctx), "2025-03-04", "a replaced one keeps its first day");
			await held.changeFacts!({ changes: [{ post, translatedAt: "", summary: "Một câu." }] }, ctx);
			assert.equal(await dayOf(held, post, ctx), "2025-03-04", "it is never taken away");
			await held.savePost!({ ...save, replace: true, translatedAt: "2025-03-05" }, ctx);
			assert.equal(await dayOf(held, post, ctx), "2025-03-05");
			for (const translatedAt of ["2026-02-30", "hôm qua"]) {
				await refused(held.savePost!({ ...save, replace: true, translatedAt }, ctx), "invalid", "badDay");
				await refused(held.changeFacts!({ changes: [{ post, translatedAt }] }, ctx), "invalid", "badDay");
			}
		});
	});

	it("travels in meta.json; a file that says none takes today, and later changes nothing", async () => {
		const out = join(folder, "xuat");
		const source = join(folder, "nguon");
		const said = { source_url: "https://b.example/a", translated_at: "2025-03-04" };
		await postIn(source, "a", "# A\n\nchữ", said);
		await postIn(source, "b", "# B\n\nchữ", { source_url: "https://b.example/b", translated_at: "lúc nào đó" });
		await as(owner, async (held, ctx) => {
			assert.equal((await held.runImport!({ folder: source, update: false }, ctx)).imported, 2);
			const at = async (url: string) => (await held.findByUrl!({ url }, ctx)).post!;
			assert.equal(await dayOf(held, await at("https://b.example/a"), ctx), "2025-03-04");
			const other = await at("https://b.example/b");
			assert.equal(await dayOf(held, other, ctx), dayAt(Date.now()));
			await held.changeFacts!({ changes: [{ post: other, translatedAt: "2025-01-02" }] }, ctx);
			const statuses = async (from: string) =>
				(await held.previewImport!({ folder: from }, ctx)).entries.map(({ status }) => status);
			assert.deepEqual(await statuses(source), ["same", "same"], "a file without a day says nothing");
			await held.exportPosts!({ folder: out }, ctx);
			assert.equal(JSON.parse(await readFile(join(out, "b/meta.json"), "utf8")).translated_at, "2025-01-02");
			assert.deepEqual(await statuses(out), ["same", "same"]);
			await postIn(source, "a", "# A\n\nchữ", { ...said, translated_at: "2025-03-01" });
			assert.deepEqual(await statuses(source), ["changed", "same"]);
			await held.runImport!({ folder: source, update: true }, ctx);
			assert.equal(await dayOf(held, await at("https://b.example/a"), ctx), "2025-03-01");
		});
	});
});
