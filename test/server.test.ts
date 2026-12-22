// The library on a real server, This device the machine: who gets what, an import previewed, run and repeated, what it
// never reads, the search, the marks, an export read back, and a translation started as the person.
import assert from "node:assert/strict";
import { mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	person,
	refused,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type LibraryId, LibraryKind, type PostRow } from "../contract.ts";
import { dayAt } from "../dates.ts";
import { emptyFolder, PNG, postIn, SVG } from "./fixtures.ts";
import { pluginCopy } from "./plugin-copy.ts";

let plugin: string;
let t: TestServer;
let pi: WorkspaceId;
let library: LibraryId;
let owner: PagePerson;
let folder: string;
let outside: string;

before(async () => {
	plugin = await pluginCopy();
});
after(() => rm(dirname(plugin), { recursive: true, force: true }));

beforeEach(async () => {
	t = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	({ pi, library } = await t.host.root(async (ctx) => {
		const one = await ctx.get(OneThing, { kind: LibraryKind.name });
		return {
			// The one thing of the kind.
			library: (await until(one.thing, (thing) => thing !== "", within("the library", ctx))) as LibraryId,
			pi: await (await ctx.get(Things, {})).pi({}, ctx),
		};
	}, context));
	folder = await emptyFolder();
	outside = await emptyFolder();
});

afterEach(async () => {
	await t?.close(context);
	await rm(folder, { recursive: true, force: true });
	await rm(outside, { recursive: true, force: true });
});

type Library = Reference<typeof LibraryKind.contract>;

/** Runs `fn` with the library held as `who`, over a link signed in as them. */
async function as<T>(who: PagePerson, fn: (held: Library, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(
		async (ctx) => fn(await ctx.get(LibraryKind.contract, { workspace: pi, thing: library }), ctx),
		context,
	);
}

/** The posts once there are `count`. */
async function posts(held: Library, count: number, ctx: Ctx<PiRoamPrincipal>): Promise<readonly PostRow[]> {
	return (await until(held.posts!, ({ rows }) => rows.length === count, within(`${count} posts`, ctx))).rows;
}

const RUST = "# Rust và C++\n\nBài về bộ nhớ an toàn.\n\n![sơ đồ](images/a.png)\n\n![mất](images/gone.png)\n";

describe("who gets what", () => {
	it("a Viewer reads, a Participant saves and tags, an Editor imports and deletes", async () => {
		const vi = await person(t, { name: "Vi", in: [pi], role: "viewer" }, context);
		const pa = await person(t, { name: "Pa", in: [pi], role: "participant" }, context);
		await as(vi, async (held) => {
			assert.notEqual(held.posts, undefined);
			assert.equal(held.savePost, undefined);
			assert.equal(held.startTranslation, undefined);
			assert.equal(held.previewImport, undefined);
		});
		await as(pa, async (held) => {
			assert.notEqual(held.savePost, undefined);
			assert.equal(held.removePost, undefined);
			assert.equal(held.exportPosts, undefined);
		});
		await as(owner, async (held) => assert.notEqual(held.runImport, undefined));
	});

	it("reads no file of the machine for a person who may not use it", async () => {
		const pa = await person(t, { name: "Pa", in: [pi], role: "participant" }, context);
		await postIn(folder, "a", RUST);
		await as(pa, async (held, ctx) => {
			await refused(held.savePost!({ file: join(folder, "a/index.md") }, ctx), "forbidden");
			const saved = await held.savePost!({ markdown: "# Chữ thôi\n\nKhông cần file." }, ctx);
			assert.equal(saved.status, "saved");
		});
	});
});

describe("an import", () => {
	it("previews, imports, and repeated adds nothing", async () => {
		await postIn(
			folder,
			"rust",
			RUST,
			{
				title: "Rust và C++",
				source_url: "https://www.blog.example/rust/?utm_source=x",
				author: "Ann",
				published_at: "2024-05-01",
				missing_images: ["images/bia.png"],
			},
			{ "images/a.png": PNG },
		);
		await postIn(folder, "rust-lan-hai", RUST, { source_url: "http://blog.example/rust" }, { "images/a.png": PNG });
		await postIn(folder, "doc", "# Chỉ có doc\n\nchữ", { claude_doc_url: "https://docs.example/1" });
		await postIn(folder, "tron", "chữ không tựa", "{ hỏng");
		await mkdir(join(folder, "rong"));
		await writeFile(join(folder, "le.md"), "# Bài lẻ\n\n![p](anh/p.png)");
		await mkdir(join(folder, "anh"));
		await writeFile(join(folder, "anh/p.png"), PNG);
		const before = await tree(folder);
		await as(owner, async (held, ctx) => {
			const seen = await held.previewImport!({ folder }, ctx);
			assert.deepEqual(
				seen.entries.map(({ name, status, images, missing, badMeta }) => [
					name,
					status,
					images,
					missing.length,
					badMeta,
				]),
				[
					["le.md", "new", 1, 0, false],
					["doc", "new", 0, 0, false],
					["rust", "new", 1, 2, false],
					["rust-lan-hai", "repeated", 1, 1, false],
					["tron", "new", 0, 0, true],
				],
			);
			assert.deepEqual(seen.entries.find(({ name }) => name === "rust")?.missing, [
				{ path: "images/gone.png", why: "notFound" },
				{ path: "images/bia.png", why: "declared" },
			]);
			assert.deepEqual(seen.unreadable, [{ name: "rong", why: "noMarkdown" }]);
			await posts(held, 0, ctx); // a preview writes nothing

			const done = await held.runImport!({ folder, update: false }, ctx);
			assert.deepEqual([done.imported, done.updated, done.skipped], [4, 0, 1]);
			assert.deepEqual(
				done.missing.map(({ title, missing }) => [title, missing.length]),
				[["Rust và C++", 2]],
			);
			const rows = await posts(held, 4, ctx);
			const rust = rows.find(({ title }) => title === "Rust và C++")!;
			assert.deepEqual(
				[rust.author, rust.site, rust.publishedAt, rust.images],
				["Ann", "blog.example", "2024-05-01", 1],
			);
			assert.equal((await held.readPost!({ post: rust.post }, ctx)).markdown, RUST);
			assert.deepEqual(await held.readImage!({ post: rust.post, path: "images/a.png" }, ctx), {
				mime: "image/png",
				base64: PNG.toString("base64"),
			});

			const again = await held.runImport!({ folder, update: true }, ctx);
			assert.deepEqual([again.imported, again.updated, again.skipped], [0, 0, 5]);
			await posts(held, 4, ctx);
		});
		assert.deepEqual(await tree(folder), before, "the originals are as they were");
	});

	it("updates a changed post only when asked, keeping its tags and marks, also from another folder", async () => {
		await postIn(folder, "a", "# A\n\ncũ", { source_url: "https://b.example/a" });
		await postIn(outside, "khac", "# A\n\nmới", { source_url: "https://b.example/a#x" });
		await as(owner, async (held, ctx) => {
			await held.runImport!({ folder, update: false }, ctx);
			const [row] = await posts(held, 1, ctx);
			await held.changeTags!({ post: row!.post, add: ["Rust ", "rust"], remove: [] }, ctx);
			await held.markRead!({ post: row!.post, read: true }, ctx);
			const seen = await held.previewImport!({ folder: outside }, ctx);
			assert.equal(seen.entries[0]!.status, "changed");
			assert.equal((await held.runImport!({ folder: outside, update: false }, ctx)).skipped, 1);
			assert.match((await held.readPost!({ post: row!.post }, ctx)).markdown, /cũ/);
			assert.equal((await held.runImport!({ folder: outside, update: true }, ctx)).updated, 1);
			const { markdown, row: now } = await held.readPost!({ post: row!.post }, ctx);
			assert.match(markdown, /mới/);
			assert.deepEqual(now.tags, ["rust"]);
			await until(held.readPosts!, ({ rows }) => rows.length === 1, within("the mark", ctx));
		});
	});

	it("knows a post by the original's other address", async () => {
		await postIn(folder, "x", "# A\n\nchữ", {
			source_url: "https://x.com/example/status/1",
			source_url_alternate: "https://www.boats.example/blog/a/",
		});
		await as(owner, async (held, ctx) => {
			await held.runImport!({ folder, update: false }, ctx);
			const [row] = await posts(held, 1, ctx);
			assert.deepEqual(row!.alternateUrls, ["https://www.boats.example/blog/a/"]);
			assert.deepEqual(await held.findByUrl!({ url: "https://boats.example/blog/a?utm_source=z" }, ctx), {
				post: row!.post,
			});
			// Saved again under the other address: one post, found by both.
			const save = { markdown: "# A\n\nmới", sourceUrl: "https://boats.example/blog/a" };
			assert.equal((await held.savePost!(save, ctx)).status, "exists");
			assert.equal((await held.savePost!({ ...save, replace: true }, ctx)).status, "updated");
			assert.deepEqual(await held.findByUrl!({ url: "https://twitter.com/example/status/1" }, ctx), {
				post: row!.post,
			});
			await held.removePost!({ post: row!.post }, ctx);
			assert.deepEqual(await held.findByUrl!({ url: "https://boats.example/blog/a" }, ctx), { post: null });
		});
	});

	it("takes one plain Markdown file, `~` paths, and says what it can't open", async () => {
		const home = join(t.home, "Documents/blogs");
		await mkdir(home, { recursive: true });
		await writeFile(join(home, "mot.md"), "# Một\n\n![x](x.png)");
		await writeFile(join(home, "x.png"), PNG);
		await as(owner, async (held, ctx) => {
			const one = await held.runImport!({ folder: "~/Documents/blogs/mot.md", update: false }, ctx);
			assert.deepEqual([one.imported, one.missing], [1, []]);
			assert.equal((await held.runImport!({ folder: "~/Documents/blogs", update: false }, ctx)).skipped, 1);
			await refused(held.previewImport!({ folder: "~/khong-co" }, ctx), "invalid", "pathNotFound");
			await refused(held.previewImport!({ folder: "Documents" }, ctx), "invalid", "pathNotFull");
			await refused(held.previewImport!({ folder: "~/Documents/blogs/x.png" }, ctx), "invalid", "notMarkdown");
		});
	});

	it("reads nothing outside a post's folder, through `..` or a link", async () => {
		await writeFile(join(outside, "secret.png"), PNG);
		await writeFile(join(outside, "secret.md"), "# Bí mật");
		await writeFile(join(outside, "meta.json"), JSON.stringify({ title: "Bí mật" }));
		const at = await postIn(
			folder,
			"xau",
			`# Xấu\n\n![1](../../${outside.split("/").at(-1)}/secret.png)\n![2](images/link.png)\n![3](${outside}/secret.png)\n![4](file:///etc/passwd)\n![5](images/text.png)\n![6](thu/secret.png)`,
			undefined,
			{ "images/text.png": "không phải ảnh" },
		);
		await symlink(join(outside, "secret.png"), join(at, "images/link.png"));
		await symlink(outside, join(at, "thu"));
		await symlink(join(outside, "meta.json"), join(at, "meta.json"));
		await mkdir(join(folder, "lien-ket"));
		await symlink(join(outside, "secret.md"), join(folder, "lien-ket/index.md"));
		await symlink(outside, join(folder, "ca-thu-muc"));
		await as(owner, async (held, ctx) => {
			const seen = await held.previewImport!({ folder }, ctx);
			assert.deepEqual(seen.unreadable, [
				{ name: "ca-thu-muc", why: "link" },
				{ name: "lien-ket", why: "outside" },
			]);
			const [entry] = seen.entries;
			assert.deepEqual([entry!.title, entry!.images, entry!.badMeta], ["Xấu", 0, true]);
			assert.deepEqual(
				entry!.missing.map(({ why }) => why),
				["outside", "outside", "outside", "remote", "notImage", "outside"],
			);
		});
	});
});

describe("saving", () => {
	it("takes text with pictures from files, and answers `exists` for a post it has", async () => {
		await writeFile(join(outside, "tai-ve.svg"), SVG);
		await as(owner, async (held, ctx) => {
			const args = {
				markdown: "# Tựa trong bài\n\n![s](images/s.svg)\n\n![w](https://b.example/w.png)",
				sourceUrl: "https://b.example/s",
				tags: ["Web"],
				images: [{ path: "./images/s.svg", file: join(outside, "tai-ve.svg") }],
			};
			const saved = await held.savePost!(args, ctx);
			assert.deepEqual(
				[saved.status, saved.images, saved.missing],
				["saved", 1, [{ path: "https://b.example/w.png", why: "remote" }]],
			);
			assert.equal((await held.readImage!({ post: saved.post, path: "images/s.svg" }, ctx)).mime, "image/svg+xml");
			const again = await held.savePost!({ ...args, title: "Khác" }, ctx);
			assert.deepEqual([again.status, again.post], ["exists", saved.post]);
			assert.equal((await held.readPost!({ post: saved.post }, ctx)).row.title, "Tựa trong bài");
			const over = await held.savePost!({ ...args, title: "Khác", replace: true }, ctx);
			assert.deepEqual([over.status, over.post], ["updated", saved.post]);
			assert.deepEqual(await held.findByUrl!({ url: "http://www.b.example/s/?utm_x=1" }, ctx), { post: saved.post });
			await refused(held.savePost!({ markdown: "a", file: "/b.md" }, ctx), "invalid", "saveWhat");
			await refused(
				held.savePost!({ markdown: "chữ", title: "x", images: [{ path: "../a.png", file: "/a.png" }] }, ctx),
				"invalid",
				"badImagePath",
			);
		});
	});

	it("makes one post of two saves at once", async () => {
		await as(owner, async (held, ctx) => {
			const save = () => held.savePost!({ markdown: "# A\n\nchữ", sourceUrl: "https://b.example/a" }, ctx);
			const answers = await Promise.all([save(), save(), save()]);
			assert.deepEqual(answers.map(({ status }) => status).sort(), ["exists", "exists", "saved"]);
			await posts(held, 1, ctx);
		});
	});
});

describe("the search", () => {
	it("finds titles and text, with and without diacritics, the closest first", async () => {
		await as(owner, async (held, ctx) => {
			const save = async (markdown: string) => (await held.savePost!({ markdown }, ctx)).post;
			const memory = await save("# Quản lý bộ nhớ\n\nCon trỏ thông minh.");
			const text = await save("# Bài khác\n\nNói thêm về Bộ Nhớ đệm và đường dẫn.");
			const plain = await save("# Ghi chu\n\nbo nho khong dau");
			const found = async (query: string) => (await held.search!({ query }, ctx)).map(({ post }) => post);
			assert.deepEqual(await found("bộ nhớ"), [memory, text, plain]);
			assert.deepEqual(new Set(await found("bo nho")), new Set([memory, text, plain]));
			assert.deepEqual(await found("DUONG dan"), [text]);
			assert.deepEqual(await found("bộ con trỏ"), [memory]);
			const apart = await save("# Con đường\n\nTrỏ tới bộ khác, thông tin rồi minh hoạ.");
			assert.deepEqual(await found("tro thong minh"), [memory, apart]);
			assert.deepEqual(await found("không có đâu"), []);
			assert.deepEqual(await found("  "), []);
			assert.match((await held.search!({ query: "đệm" }, ctx))[0]!.snippet, /Bộ Nhớ đệm/);
		});
	});
});

describe("read marks", () => {
	it("are each reader's own, and go with the post", async () => {
		const vi = await person(t, { name: "Vi", in: [pi], role: "viewer" }, context);
		const { post } = await as(owner, (held, ctx) => held.savePost!({ markdown: "# A\n\nchữ" }, ctx));
		await as(vi, async (held, ctx) => {
			await held.markRead!({ post, read: true }, ctx);
			await until(held.readPosts!, ({ rows }) => rows.length === 1, within("Vi's mark", ctx));
		});
		await as(owner, async (held, ctx) => {
			assert.deepEqual((await until(held.readPosts!, () => true, ctx)).rows, []);
			await held.removePost!({ post }, ctx);
			await posts(held, 0, ctx);
			await refused(held.readPost!({ post }, ctx), "invalid", "noPost");
			await refused(held.markRead!({ post, read: true }, ctx), "invalid", "noPost");
		});
		await as(vi, async (held, ctx) => {
			await until(held.readPosts!, ({ rows }) => rows.length === 0, within("no mark", ctx));
		});
	});
});

describe("an export", () => {
	it("writes the layout an import reads, and never over a folder that is there", async () => {
		await postIn(folder, "a", RUST, { source_url: "https://b.example/a", author: "Ann" }, { "images/a.png": PNG });
		const out = join(outside, "xuat");
		await as(owner, async (held, ctx) => {
			await held.runImport!({ folder, update: false }, ctx);
			assert.deepEqual(await held.exportPosts!({ folder: out }, ctx), {
				folder: out,
				written: ["rust-va-c"],
				skipped: [],
			});
			assert.equal(await readFile(join(out, "rust-va-c/index.md"), "utf8"), RUST);
			assert.deepEqual(await readFile(join(out, "rust-va-c/images/a.png")), PNG);
			assert.deepEqual(JSON.parse(await readFile(join(out, "rust-va-c/meta.json"), "utf8")), {
				title: "Rust và C++",
				source_url: "https://b.example/a",
				author: "Ann",
				missing_images: ["images/gone.png"],
				language: "en",
				translated_at: dayAt(Date.now()),
			});
			assert.equal((await held.previewImport!({ folder: out }, ctx)).entries[0]!.status, "same");
			await writeFile(join(out, "rust-va-c/index.md"), "của tôi");
			assert.deepEqual((await held.exportPosts!({ folder: out }, ctx)).skipped, ["rust-va-c"]);
			assert.equal(await readFile(join(out, "rust-va-c/index.md"), "utf8"), "của tôi");
		});
	});
});

describe("a new translation", () => {
	it("makes a session as the person and sends their request; refused for who may make none", async () => {
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script: ["Xong."] }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const pa = await person(t, { name: "Pa", in: [pi], role: "participant" }, context);
		await as(pa, async (held, ctx) => {
			await refused(held.startTranslation!({ url: "https://b.example/a", model }, ctx), "forbidden", "noSession");
		});
		const ed = await person(t, { name: "Ed", in: [pi], role: "editor" }, context);
		const { session, sent } = await as(ed, async (held, ctx) => {
			await refused(held.startTranslation!({ url: "file:///etc/passwd", model }, ctx), "invalid", "badAddress");
			await refused(
				held.startTranslation!({ url: "https://b.example/a", model, language: "tiếng Lào" }, ctx),
				"invalid",
				"badLanguage",
			);
			return held.startTranslation!({ url: "https://b.example/a", model, language: "lo", texts: "vi" }, ctx);
		});
		assert.equal(sent, true);
		// Ed made it (its Admin), and its transcript holds the request as Ed's message.
		await (await t.client(ed, context)).root(async (ctx) => {
			const place = await ctx.get(Workspace, { workspace: session });
			assert.notEqual(withTicks(place, "share"), undefined);
			assert.equal(withTicks(place, "present")!.info.value.name, "Dịch blog b.example");
			const { AgentConversation, AgentKind } = await import("@earendil-works/pi-roam/v1/sessions");
			const { idOf, sessionOf, ThingsList } = await import("@earendil-works/pi-roam/v1");
			const list = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
			const { rows } = await until(list.list, ({ rows }) => rows.length > 0, within("the agent", ctx));
			const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, rows[0]!)! });
			const main = (await until(agent.main!, (key) => key !== null, within("main", ctx)))!;
			const feed = withTicks(
				await ctx.get(AgentConversation, { session: sessionOf(session), conversation: main }),
				"read",
			)!;
			await until(
				feed.view,
				(view) => {
					const text = JSON.stringify(view);
					return text.includes("https://b.example/a") && text.includes(ed.person);
				},
				within("Ed's request", ctx),
			);
		}, context);
	});
});

describe("a translation's model", () => {
	it("is the one chosen, thinking level and all, in the session made", async () => {
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script: ["Xong."] }, context);
		const model = { provider, model: ids.model("faux-thinking"), thinking: "high" } as const;
		const { session } = await as(owner, (held, ctx) =>
			held.startTranslation!({ url: "https://b.example/a", language: "vi", model }, ctx),
		);
		await (await t.client(owner, context)).root(async (ctx) => {
			const { AgentKind } = await import("@earendil-works/pi-roam/v1/sessions");
			const { idOf, ThingsList } = await import("@earendil-works/pi-roam/v1");
			const list = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
			const { rows } = await until(list.list, ({ rows }) => rows.length > 0, within("the agent", ctx));
			const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, rows[0]!)! });
			assert.deepEqual(await until(agent.model!, (now) => now !== null, within("its model", ctx)), model);
		}, context);
	});

	it("is refused where it isn't offered, or no more, and no session is left of it", async () => {
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script: ["Xong."] }, context);
		const start = (model: string) =>
			as(owner, (held, ctx) =>
				held.startTranslation!(
					{
						url: "https://b.example/a",
						language: "vi",
						model: { provider, model: ids.model(model), thinking: "off" },
					},
					ctx,
				),
			);
		await refused(start("khong-co"), "forbidden", "modelNotOfferedHere");
		await t.host.root(async (ctx) => (await ctx.get(Things, {})).remove({ thing: provider }, ctx), context);
		await refused(start("faux-1"), "forbidden", "modelNotOfferedHere");
		await t.host.root(
			async (ctx) => {
				const place = withTicks(await ctx.get(Workspace, { workspace: pi }), "present")!;
				const { rows } = await until(place.children, () => true, ctx);
				assert.deepEqual(rows, []);
			},
			context,
			{ principal: owner },
		);
	});
});

/** Every file below `at` with its content. */
async function tree(at: string): Promise<Record<string, string>> {
	const found: Record<string, string> = {};
	for (const entry of await readdir(at, { recursive: true, withFileTypes: true }))
		if (entry.isFile())
			found[join(entry.parentPath, entry.name)] = (await readFile(join(entry.parentPath, entry.name))).toString(
				"base64",
			);
	return found;
}
