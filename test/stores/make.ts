// Makes the stores the upgrade tests open (`old-stores.ts`), by running a version of the plugin on a test server and
// keeping its tables. Before a release that changes what is stored: `npm run stores` keeps this version's; name it in
// `VERSIONS` then.
//
//   npm run stores                                 this version's
//   npm run stores -- <version> <its sources>      an older one's, from a folder holding its sources
//   npm run stores -- --check [<version> <its sources>]…
//
// `--check` writes nothing. It runs each version named (this one always), and holds that what it writes is the file kept
// here (the newest at or before it: a version that stores nothing new has none of its own), and that this version makes
// the same of both: of the store that server really left, and of the file.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	ids,
	owner as machineOwner,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import {
	type LibraryId,
	LibraryKind,
	LibraryKindV1,
	LibraryKindV2,
	LibraryKindV3,
	LibraryKindV4,
	type PostId,
	type TopicId,
} from "../../contract.ts";
import { emptyFolder } from "../fixtures.ts";
import {
	type Names,
	oldPostIn,
	putTables,
	settled,
	storeOfVersion,
	type Tables,
	tablesIn,
	VERSIONS,
	type Version,
} from "../old-stores.ts";

/** The kind each version serves; every member used of it here is as the newest has it. */
const KINDS: Readonly<Record<string, Pick<typeof LibraryKind, "contract">>> = {
	"0.1.0": LibraryKindV1 as never,
	"0.2.0": LibraryKindV2 as never,
	"0.2.1": LibraryKindV2 as never,
	"0.3.1": LibraryKindV3 as never,
	"0.4.0": LibraryKindV3 as never,
	"0.5.0": LibraryKindV4 as never,
};
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** A picture of one point. */
const COVER = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";

const later = (version: string, than: string) => version.localeCompare(than, "en", { numeric: true }) > 0;

/** The version whose kept store `version` writes. */
function keptFor(version: string): Version {
	const kept = VERSIONS.findLast((one) => !later(one, version));
	assert.ok(kept !== undefined, `no store kept at or before ${version}`);
	return kept;
}

/** The version in the sources `from`. */
const versionIn = async (from: string): Promise<string> =>
	JSON.parse(await readFile(join(from, "plugin.json"), "utf8")).version;

/** A copy of the sources in `from` a server can load; `dirname` of it is the folder to remove. */
async function pluginFrom(from: string): Promise<string> {
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "hoan-blogs-plugin-"))), "blog-library");
	await mkdir(copy);
	for (const entry of await readdir(from, { withFileTypes: true }))
		if (entry.isFile() && (/\.(tsx?|css)$/.test(entry.name) || ["plugin.json", "README.md"].includes(entry.name)))
			await cp(join(from, entry.name), join(copy, entry.name));
	await writeFile(join(copy, "package.json"), JSON.stringify({ name: "old", type: "module" }));
	return copy;
}

/** Runs `version`'s plugin on invented posts; answers the stopped server and what its rows name. */
async function written(version: string, plugin: string): Promise<{ server: TestServer; names: Names }> {
	const server = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	const folder = await emptyFolder();
	try {
		const { library, pi } = await server.host.root(async (ctx) => {
			const one = await ctx.get(OneThing, { kind: LibraryKind.name });
			const library = await until(one.thing, (thing) => thing !== "", within("the library", ctx));
			return { library: library as LibraryId, pi: await (await ctx.get(Things, {})).pi({}, ctx) };
		}, context);
		const owner = await machineOwner(server, context);
		const ann = await person(server, { name: "Ann", in: [pi], role: "editor" }, context);
		const kind = KINDS[version] ?? LibraryKind;
		type Library = Reference<typeof LibraryKind.contract>;
		const as = async <T>(who: typeof owner, fn: (held: Library, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			(await server.client(who, context)).root(
				async (ctx) => fn(await ctx.get(kind.contract, { workspace: pi, thing: library }), ctx),
				context,
			);
		const has = (since: string) => !later(since, version);
		// Each save in a moment of its own, so their order is the same at every run.
		const pause = () => new Promise((done) => setTimeout(done, 10));
		await oldPostIn(folder);
		const post = await as(owner, async (held, ctx) => {
			await held.runImport!({ folder, update: false }, ctx);
			const { post } = await held.findByUrl!({ url: "https://blog.example/a" }, ctx);
			await pause();
			// The oddest row: no address, no picture, no word.
			const odd = (await held.savePost!({ markdown: "***", title: "Lạ" }, ctx)).post;
			await pause();
			await held.markRead!({ post: post!, read: true }, ctx);
			if (has("0.3.0")) await shelved(held, post!, odd, ctx);
			if (has("0.5.0")) {
				await pause();
				await held.savePost!({ markdown: "# 小さい船\n\n船は小さい。", language: "ja" }, ctx);
				await held.changeSettings!({ language: "ja", notes: "Ngắn." }, ctx);
			}
			if (has("0.6.0")) {
				const { rows } = await until(held.posts!, ({ rows }) => rows.length === 3, within("the posts", ctx));
				const changes = rows.map(({ post }) => ({ post, translatedAt: "2025-03-04" }));
				await held.changeFacts!({ changes }, ctx);
			}
			return post!;
		});
		const names = {
			library: library as string,
			owner: owner.person as string,
			ann: ann.person as string,
			folder,
			...NO_CHATS,
		};
		if (has("0.2.0")) {
			const provider = await testModelProvider(server, { workspace: pi, by: owner, script: ["Vâng."] }, context);
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			for (const [who, chat, place] of [
				[owner, "ownerChat", "ownerPlace"],
				[ann, "annChat", "annPlace"],
			] as const) {
				await pause();
				const opened = await as(who, (held, ctx) => held.openChat!({ post, model }, ctx));
				assert.ok(opened.kind === "open");
				names[chat] = opened.session;
				if (!has("0.2.1")) continue;
				const parent = await server.host.root(
					async (ctx) => {
						const made = await ctx.get(Workspace, { workspace: opened.session });
						const info = withTicks(made, "present")!.info.value;
						assert.ok(info.present && info.parent !== null);
						return info.parent;
					},
					context,
					{ principal: who },
				);
				names[place] = parent;
			}
		}
		await server.stop(context);
		return { server, names };
	} catch (error) {
		await server.close(context);
		throw error;
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

const NO_CHATS = { ownerChat: "", annChat: "", ownerPlace: "", annPlace: "" };

/** What topics and covers add: a topic made by hand and put first, a cover kept. */
async function shelved(
	held: Reference<typeof LibraryKind.contract>,
	post: PostId,
	odd: PostId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	await held.changeFacts!({ changes: [{ post: odd, topic: "AI" }] }, ctx);
	const { rows } = await until(held.topics!, ({ rows }) => rows.length === 2, within("the topics", ctx));
	const first = rows.find(({ name }) => name === "AI")!.topic as TopicId;
	await held.orderTopics!({ topics: [first] }, ctx);
	const { updatedAt } = await held.readCover!({ post }, ctx);
	await held.keepCover!({ post, updatedAt, cover: { mime: "image/webp", base64: COVER } }, ctx);
}

/** The tables the plugin in this repository makes of those in the stopped server's `dataDir`; the server is gone then. */
async function upgraded(dataDir: string): Promise<Tables> {
	const plugin = await pluginFrom(ROOT);
	const server = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER], dataDir }, context);
	try {
		await server.host.root(async (ctx) => {
			const one = await ctx.get(OneThing, { kind: LibraryKind.name });
			await until(one.thing, (thing) => thing !== "", within("the library", ctx));
		}, context);
		// Its store is open once a member of the library was read, its rows changed and its settings written down.
		const owner = await machineOwner(server, context);
		await (await server.client(owner, context)).root(async (ctx) => {
			const pi = await server.host.root(async (on) => (await on.get(Things, {})).pi({}, on), context);
			const thing = await server.host.root(
				async (on) => (await on.get(OneThing, { kind: LibraryKind.name })).thing.value as LibraryId,
				context,
			);
			const held = await ctx.get(LibraryKind.contract, { workspace: pi, thing });
			await until(held.posts!, ({ rows }) => rows.length > 1, within("the posts", ctx));
			await until(held.settings!, ({ language }) => language !== "", within("the settings", ctx));
		}, context);
		assert.deepEqual(server.errors, []);
		await server.stop(context);
		return tablesIn(server.dataDir);
	} finally {
		await server.close(context);
		await rm(dirname(plugin), { recursive: true, force: true });
	}
}

/** `tables` with a post's day of translation as `day` where it is the day it was saved: the runs' days differ. */
function withoutDays(tables: Tables, raw: Tables): Tables {
	const name = "hoan.blogs.store:hoan.blogs.posts";
	const at = (column: string) => raw[name]!.columns.indexOf(column);
	const local = (time: number) => {
		const date = new Date(time);
		return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
			.map((part) => String(part).padStart(2, "0"))
			.join("-");
	};
	const days = new Set(raw[name]!.rows.map((row) => local(Number(row[at("savedAt")]))));
	return {
		...tables,
		[name]: {
			...tables[name]!,
			rows: tables[name]!.rows.map((row) =>
				row.map((cell, index) =>
					index === at("translatedAt") && days.has(String(cell)) ? "the day it was saved" : cell,
				),
			),
		},
	};
}

const args = process.argv.slice(2);
const check = args[0] === "--check";
const named = check ? args.slice(1) : args;
const sources = new Map<string, string>();
for (let at = 0; at + 1 < named.length; at += 2) sources.set(named[at]!, resolve(named[at + 1]!));
if (check || sources.size === 0) sources.set(await versionIn(ROOT), ROOT);
for (const [version, from] of sources) {
	assert.equal(await versionIn(from), version, `${from} holds version ${await versionIn(from)}`);
	const plugin = await pluginFrom(from);
	const { server, names } = await written(version, plugin);
	try {
		const raw = tablesIn(server.dataDir);
		const kept = settled(raw, names);
		if (!check) {
			const file = join(ROOT, `test/stores/${version}.json`);
			await writeFile(file, `${JSON.stringify({ version, tables: kept }, null, "\t")}\n`);
			console.log(`${version}: written`);
			continue;
		}
		const its = keptFor(version);
		const { tables } = JSON.parse(await readFile(join(ROOT, `test/stores/${its}.json`), "utf8"));
		assert.deepEqual(kept, tables, `${version} writes another store than the one kept of ${its}`);
		const really = await upgraded(server.dataDir);
		// The same server again, with the file's tables in place of its own.
		const again = await written(version, plugin);
		putTables(again.server.dataDir, await storeOfVersion(its, again.names));
		const fromFile = await upgraded(again.server.dataDir);
		assert.deepEqual(
			withoutDays(settled(fromFile, again.names), fromFile),
			withoutDays(settled(really, names), really),
			`${version}: the file opens as another library`,
		);
		console.log(`${version}: the store kept of ${its} is what it writes, and opens as its own does`);
	} finally {
		await server.close(context);
		await rm(dirname(plugin), { recursive: true, force: true });
	}
}
// A stopped server's timers must not keep the command.
process.exit(0);
