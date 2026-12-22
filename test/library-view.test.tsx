// The library's view on page stand-ins (`/v1/testing/page`): the list and its filters, the search, a post read with its
// notes, code, pictures and what is missing, nothing of its raw HTML drawn; the controls each role gets; the import's
// preview before its import; a translation started, or its request copied.
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
	allow,
	constant,
	BACKGROUND_CONTEXT as context,
	defineFacet,
	forbidden,
	invalid,
	ordered,
	type Static,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { DESKTOP, ids, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInRows } from "@earendil-works/pi-roam/v1/testing/page";
import { appView, CodeIcon, PageView, usePageView, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections, type RailModel } from "@earendil-works/pi-roam/v1/web/coding";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { waitFor } from "@testing-library/dom";
import {
	type ChatOpened,
	type ImportPreview,
	KnownTexts,
	LibraryKind,
	LibraryView,
	type PostId,
	PostLength,
	PostRow,
	ReadMark,
	type Settings,
	type TopicId,
	TopicRow,
	TranslationModel,
} from "../contract.ts";
import { messages } from "../messages.ts";
import { SavedPost } from "../saved-card.tsx";
import libraryWeb from "../web.tsx";
import { PNG } from "./fixtures.ts";

const pi = ids.workspace("pi");
const library = ids.thing("library", LibraryKind);
/** The chat's session: a workspace the page may not see, so no conversation is drawn on stand-ins. */
const CHAT = ids.workspace("chat");
const defaults = ids.thing("defaults", SessionDefaultsKind);
const MODEL = { provider: ids.thing("login"), model: ids.model("m1"), thinking: "off" } as ModelChoice;
const Order = ordered(PostRow, { key: ["post"], order: ["title", "post"] });

/** Stands in for the coding app: its rail's header alone. */
const coding = defineFacet((host, self) => {
	host.serve(CodingRailSections, { compose: (entries) => entries.flatMap(({ value }) => value) });
	appView(self, { id: CodingApp, title: messages.message("view"), icon: CodeIcon, component: Rail });
});

function Rail() {
	return (
		<>
			<p>rail</p>
			{(useRegistry(CodingRailSections) ?? []).map(({ part, component: Section }) => (
				<Section key={part} model={{} as RailModel} root={pi} />
			))}
		</>
	);
}

function Page() {
	return <PageView current page={usePageView()} />;
}

const id = (name: string) => name as PostId; // the test's own ids

function row(fields: Partial<PostRow> & { readonly post: PostId; readonly title: string }): PostRow {
	return {
		author: "",
		site: "",
		sourceUrl: "",
		alternateUrls: [],
		docUrl: "",
		publishedAt: "",
		tags: [],
		images: 0,
		missing: [],
		savedAt: 1 as PostRow["savedAt"],
		updatedAt: 1 as PostRow["updatedAt"],
		topic: "",
		summary: "",
		cover: false,
		language: "vi",
		translatedAt: "2026-12-11",
		...fields,
	};
}

const BOATS = row({
	post: id("boats"),
	title: "Thuyền nhỏ — Bản dịch tiếng Việt",
	author: "Binh",
	site: "x.com",
	sourceUrl: "https://x.com/example/status/1",
	alternateUrls: ["https://www.boats.example/blog/thuyen/"],
	publishedAt: "2026-12-10",
	translatedAt: "2026-12-12",
	tags: ["ai"],
	missing: [{ path: "images/gone.png", why: "notFound" }],
});
const AI = "t-ai" as TopicId; // the test's own ids
const ENGINEERING = "t-en" as TopicId;
const RUST = row({ post: id("rust"), title: "Rust và C++", publishedAt: "2024-01-01", tags: ["rust"] });

const TEXT = [
	"# Thuyền nhỏ — Bản dịch tiếng Việt",
	"",
	"Dec 11, 2026 · @example",
	"",
	"10/12/2026 · Binh · [Bài gốc](https://x.com/example/status/1)",
	"",
	"---",
	"",
	"Chữ **đậm** và [link](https://b.example/x) và [xấu](javascript:alert(1)).",
	"",
	"## Phần một",
	"",
	"> 💡 **Giải thích:** dễ hiểu",
	"",
	"> ⚠️ **Lưu ý quan trọng:** cẩn thận",
	"",
	"> Lời tác giả",
	"",
	"![Sơ đồ](images/a.png)",
	"",
	"![Mất](images/gone.png)",
	"",
	"![Ra ngoài](../../etc/x.png)",
	"",
	"![Mạng](https://b.example/m.png)",
	"",
	'<script>window.hacked = true</script><img src="x" onerror="window.hacked = true">',
	"",
	"```ts",
	"const a = 1;",
	"```",
].join("\n");

const COVER = { mime: "image/webp", base64: "AAAA" };

const PREVIEW: ImportPreview = {
	folder: "/home/ann/Documents/blogs",
	entries: [
		{ name: "a", title: "Bài A", status: "new", images: 1, missing: [], badMeta: false },
		{
			name: "b",
			title: "Bài B",
			status: "changed",
			images: 0,
			missing: [{ path: "images/x.png", why: "notFound" }],
			badMeta: true,
		},
		{ name: "c", title: "Bài C", status: "same", images: 0, missing: [], badMeta: false },
	],
	unreadable: [{ name: "nhap", why: "noMarkdown" }],
};

let page: PageStandIns;
/** An answer that comes only as its case ends. */
let onItsWay = Promise.withResolvers<{ kind: "noModel" }>();
afterEach(() => {
	onItsWay.resolve({ kind: "noModel" });
	onItsWay = Promise.withResolvers();
	return page?.close(context);
});

type Ticks = readonly ("read" | "write" | "edit")[];
type Calls = { readonly name: string; readonly args: unknown }[];

/** The page at the library (`piece`: a post's id) with `posts`, those in `read` read, for a reader holding `ticks`. */
async function opened({
	posts = [BOATS, RUST],
	topics = [],
	settings = { language: "vi", notes: "", folder: "~/Documents/blogs" },
	known = "vi",
	read = [],
	ticks = ["read", "write", "edit"],
	piece,
	searchFails = false,
	model = null,
	lastModel = null,
	phone = false,
	chat = async () => ({ kind: "open" as const, session: CHAT, sent: true }),
	address,
}: {
	readonly posts?: readonly PostRow[];
	readonly topics?: readonly TopicRow[];
	readonly settings?: Settings;
	/** What the plugin's texts are in for who chose none. */
	readonly known?: string;
	readonly read?: readonly PostId[];
	readonly ticks?: Ticks;
	readonly piece?: PostId;
	readonly searchFails?: boolean;
	readonly address?: string;
	readonly model?: ModelChoice | null;
	/** What the person last translated with. */
	readonly lastModel?: ModelChoice | null;
	readonly phone?: boolean;
	/** What opening the chat answers. */
	readonly chat?: (args: unknown) => Promise<Static<typeof ChatOpened>>;
} = {}): Promise<Calls> {
	const calls: Calls = [];
	const rows = standInRows("posts", Order, posts);
	const shelves = standInRows("topics", ordered(TopicRow, { key: ["topic"], order: ["topic"] }), topics);
	const lengths = standInRows(
		"lengths",
		ordered(PostLength, { key: ["post"], order: ["post"] }),
		posts.map(({ post }) => ({ post, words: 460 })),
	);
	const Marks = ordered(ReadMark, { key: ["post"], order: ["post"] });
	const marks = standInRows(
		"marks",
		Marks,
		read.map((post) => ({ post })),
	);
	const called = (name: string, args: unknown) => calls.push({ name, args });
	let failing = searchFails;
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Global",
				things: [
					{ thing: library, kind: LibraryKind.name, name: "Thư viện blog", ticks },
					{ thing: defaults, kind: SessionDefaultsKind.name, name: "Session defaults", ticks: ["read"] },
				],
			},
			preferences: [[TranslationModel, lastModel]],
			serve: [
				rows,
				shelves,
				lengths,
				marks,
				{
					serve: (host) =>
						host.serve(KnownTexts, () => ({ texts: constant(known) }), { admit: () => constant(allow({})) }),
				},
				// No provider reaches a new session here: only the defaults' model does.
				{
					serve: (host) =>
						host.serve(
							SessionModels,
							() => ({
								complete: constant(true),
								providers: constant([]),
								listed: constant({ rows: [], moreAfter: false }),
								definition: async () => null,
								list: async () => [],
								typed: async () => [],
							}),
							{ admit: () => constant(allow({})) },
						),
				},
				standIn(SessionDefaultsKind, () => {
					const value = { model, location: null, shared: true, opensWith: null };
					return { defaults: () => constant(value), setFields: async () => value };
				}),
				standIn(LibraryKind, ({ self }) => ({
					posts: () => rows.list(self, "posts").value,
					settings: () => constant(settings),
					changeSettings: async (args) => {
						called("changeSettings", args);
						return null;
					},
					topics: () => shelves.list(self, "topics").value,
					lengths: () => lengths.list(self, "lengths").value,
					readCover: async () => ({ cover: COVER, from: null, updatedAt: BOATS.updatedAt }),
					keepCover: async () => null,
					changeFacts: async (args) => {
						called("changeFacts", args);
						return { newTopics: [] };
					},
					addTopic: async (args) => {
						called("addTopic", args);
						return { topic: AI, made: true };
					},
					renameTopic: async (args) => {
						called("renameTopic", args);
						return null;
					},
					orderTopics: async (args) => {
						called("orderTopics", args);
						return null;
					},
					mergeTopic: async (args) => {
						called("mergeTopic", args);
						return null;
					},
					removeTopic: async (args) => {
						called("removeTopic", args);
						return null;
					},
					readPosts: () => marks.list(self, "readPosts").value,
					readPost: async ({ post }) => {
						const found = posts.find((one) => one.post === post)!;
						return { row: found, markdown: TEXT };
					},
					readImage: async ({ path }) => {
						if (path !== "images/a.png") throw invalid("args", "blogs: none");
						return { mime: "image/png", base64: PNG.toString("base64") };
					},
					search: async (args) => {
						called("search", args);
						if (failing) {
							failing = false;
							throw invalid("args", "blogs: refused", {
								message: { namespace: "hoan.blogs", key: "unreachable", params: [] },
							});
						}
						return args.query === "gi do" ? [] : [{ post: RUST.post, snippet: "…bộ nhớ…" }];
					},
					findByUrl: async (args) => {
						called("findByUrl", args);
						return { post: args.url.includes("da-co") ? RUST.post : null };
					},
					markRead: async (args) => {
						called("markRead", args);
						marks.set(args.read ? [{ post: args.post }] : []);
						return null;
					},
					savePost: async () => ({
						status: "saved" as const,
						post: RUST.post,
						images: 0,
						missing: [],
						topic: "",
						newTopic: false,
					}),
					changeTags: async (args) => {
						called("changeTags", args);
						return { tags: [] };
					},
					openChat: async (args) => {
						called("openChat", args);
						return chat(args);
					},
					startTranslation: async (args) => {
						called("startTranslation", args);
						return { session: ids.workspace("s1"), sent: true };
					},
					removePost: async (args) => {
						called("removePost", args);
						return null;
					},
					previewImport: async (args) => {
						called("previewImport", args);
						return PREVIEW;
					},
					runImport: async (args) => {
						called("runImport", args);
						return { imported: 1, updated: 1, skipped: 1, unreadable: PREVIEW.unreadable, missing: [] };
					},
					exportPosts: async ({ folder }) => ({ folder, written: [], skipped: [] }),
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [
				{ name: "hoan.blogs", facet: libraryWeb },
				{ name: "test.coding", facet: coding },
			],
			viewport: phone ? PHONE : DESKTOP,
			address: address ?? `/w/${pi}/t/${library}${piece === undefined ? "" : `/-/${piece}`}?view=${LibraryView}`,
		},
		context,
	);
	page.render(<Page />);
	return calls;
}

const titles = () => [...document.querySelectorAll("[data-blogs-open-post]")].map((one) => one.textContent);
const button = (name: string | RegExp) => page.screen.findByRole("button", { name });

describe("the list", () => {
	it("shows each post's facts, the newest published first, without the words every title ends with", async () => {
		await opened({ read: [RUST.post] });
		await page.screen.findByText("Thuyền nhỏ");
		assert.deepEqual(titles(), ["Thuyền nhỏ", "Rust và C++"]);
		await page.screen.findByText("12/12/2026");
		await page.screen.findByText("Thiếu 1 ảnh");
		assert.equal(document.querySelectorAll("[data-blogs-post][data-read]").length, 1);
		assert.deepEqual(page.errors, []);
	});

	it("filters by unread, and opens a post in one step", async () => {
		await opened({ read: [RUST.post] });
		await page.user.click(await button("Chưa đọc"));
		await waitFor(() => assert.deepEqual(titles(), ["Thuyền nhỏ"]));
		await page.user.type(await page.screen.findByPlaceholderText("Tìm theo tiêu đề hoặc nội dung"), "bo nho");
		await page.screen.findByText("Không có bài nào khớp");
		await page.user.click(await button("Bỏ bộ lọc"));
		await waitFor(() => assert.equal(titles().length, 2));
		const before = page.log.moves.length;
		await page.user.click(await button("Rust và C++"));
		await page.screen.findByRole("article");
		assert.deepEqual(
			page.log.moves.slice(before).map(({ kind }) => kind),
			["push"],
		);
	});

	it("searches on the server, says when nothing matches, and offers another try after a failure", async () => {
		const calls = await opened({ searchFails: true });
		const field = await page.screen.findByPlaceholderText("Tìm theo tiêu đề hoặc nội dung");
		await page.user.type(field, "bo nho");
		await page.screen.findByText("Không kết nối được tới máy này.");
		await page.user.click(await button("Thử lại"));
		await page.screen.findByText("…bộ nhớ…");
		assert.deepEqual(titles(), ["Rust và C++"]);
		assert.deepEqual(calls.at(-1), { name: "search", args: { query: "bo nho" } });
		await page.user.clear(field);
		await waitFor(() => assert.equal(titles().length, 2));
		await page.user.type(field, "gi do");
		await page.screen.findByText("Không có bài nào khớp");
	});

	it("offers each role only what it may do", async () => {
		await opened({ posts: [], ticks: ["read"] });
		await page.screen.findByText("Các bài được lưu vào thư viện sẽ hiện ở đây.");
		assert.equal(document.querySelectorAll("[data-blogs-library] button").length, 1);
		page.behavior.setTicks(library, ["read", "write"]);
		await button("Dịch bài mới");
		await page.user.click(await button("Thêm"));
		assert.deepEqual(
			(await page.screen.findAllByRole("menuitem")).map((one) => one.textContent),
			["Ngôn ngữ hiển thị"],
			"what they read it in is each person's own",
		);
		await page.user.keyboard("{Escape}");
		page.behavior.setTicks(library, ["read", "write", "edit"]);
		await page.user.click(await button("Thêm"));
		await page.screen.findByRole("menuitem", { name: "Nhập từ thư mục" });
		assert.ok(page.screen.queryByRole("menuitem", { name: "Xuất ra Markdown" }) === null, "nothing to export");
	});
});

describe("topics", () => {
	const topics = [
		{ topic: AI, name: "AI", placed: false },
		{ topic: ENGINEERING, name: "Engineering", placed: false },
	];
	const many = Array.from({ length: 6 }, (_, at) =>
		row({
			post: id(`p${at}`),
			title: `Bài ${at}`,
			author: "Ann (@example), Bob, Cy",
			publishedAt: "2020-01-01",
			translatedAt: `2026-0${at + 1}-05`,
			summary: `Tóm tắt ${at}`,
			topic: AI,
			tags: at < 2 ? ["rust"] : [],
			cover: at === 2,
		}),
	);
	const posts = [...many, row({ post: id("lone"), title: "Lẻ", translatedAt: "2025-12-31" })];
	const nav = () => [...document.querySelectorAll("[data-blogs-topic-pick]")].map((one) => one.textContent);
	const sections = () =>
		[...document.querySelectorAll("[data-blogs-section]")].map((one) => [
			one.getAttribute("data-blogs-section"),
			one.querySelectorAll("[data-blogs-post]").length,
		]);
	const item = (name: string) => page.screen.findByRole("menuitem", { name });

	it("each have a section: one post with a cover large, four more, and the way to all; the unsorted last", async () => {
		await opened({ posts, topics });
		await waitFor(() =>
			assert.deepEqual(sections(), [
				["AI", 5],
				["Chưa xếp chủ đề", 1],
			]),
		);
		assert.deepEqual(nav(), ["Tất cả7", "AI6", "Engineering0", "Chưa xếp chủ đề1"]);
		assert.equal(titles()[0], "Bài 2", "the one with a cover, though others are newer");
		await page.screen.findByText("Tóm tắt 2");
		assert.ok(page.screen.queryByText("Tóm tắt 5") === null, "beside it, no summaries");
		assert.equal((await page.screen.findAllByText("Ann và cộng sự")).length, 5);
		assert.ok((await page.screen.findAllByText("2 phút đọc")).length > 0);
		assert.equal(document.querySelectorAll("[data-blogs-cover]").length, 1, "no box where there is no cover");
		await page.user.click(await button("Xem cả 6 bài"));
		await waitFor(() => assert.deepEqual(titles(), ["Bài 5", "Bài 4", "Bài 3", "Bài 2", "Bài 1", "Bài 0"]));
		await page.screen.findByText("Tóm tắt 5");
		assert.deepEqual(page.errors, []);
	});

	it("picked, offer the tags in use there; none where there is none", async () => {
		await opened({ posts, topics });
		assert.ok(page.screen.queryByRole("button", { name: "Thẻ" }) === null);
		await page.user.click(await button(/^AI/));
		await page.user.click(await button("Thẻ"));
		await page.user.click(await page.screen.findByRole("menuitem", { name: /^rust/ }));
		await waitFor(() => assert.deepEqual(titles(), ["Bài 1", "Bài 0"]));
		await page.user.click(await button(/^Chưa xếp chủ đề/));
		await waitFor(() => assert.deepEqual(titles(), ["Lẻ"]));
		assert.ok(page.screen.queryByRole("button", { name: /^Thẻ/ }) === null);
	});

	it("give way to the months they were translated in, and the choice is kept", async () => {
		await opened({ posts, topics });
		await page.user.click(await button("Ngày dịch"));
		await waitFor(() => assert.equal(sections().length, 7));
		assert.deepEqual(
			[sections()[0], sections().at(-1)],
			[
				["Tháng 6, 2026", 1],
				["Tháng 12, 2025", 1],
			],
		);
		await page.user.click(await button("Chủ đề"));
		await waitFor(() => assert.equal(sections().length, 2));
	});

	it("are changed from a post's row, into a new one too, by who may write", async () => {
		const calls = await opened({ posts, topics });
		await page.user.click(await button("Tùy chọn cho Lẻ"));
		assert.equal((await item("Chưa xếp chủ đề")).getAttribute("aria-current"), "true");
		await page.user.click(await item("Engineering"));
		await waitFor(() =>
			assert.deepEqual(calls.at(-1), {
				name: "changeFacts",
				args: { changes: [{ post: "lone", topic: "Engineering" }] },
			}),
		);
		await page.user.click(await button("Tùy chọn cho Lẻ"));
		await page.user.click(await item("Chủ đề mới…"));
		await page.user.type(await page.screen.findByLabelText("Tên chủ đề"), "Thiết kế{Enter}");
		await waitFor(() => assert.deepEqual(calls.at(-1)?.args, { changes: [{ post: "lone", topic: "Thiết kế" }] }));
		page.behavior.setTicks(library, ["read"]);
		await waitFor(() => assert.ok(page.screen.queryByRole("button", { name: "Tùy chọn cho Lẻ" }) === null));
	});

	it("are arranged in their sheet", async () => {
		const calls = await opened({ posts, topics });
		const last = (name: string, args: unknown) => waitFor(() => assert.deepEqual(calls.at(-1), { name, args }));
		await page.user.click(await button("Thêm"));
		await page.user.click(await item("Sắp xếp chủ đề"));
		await page.user.click(await button("Đưa AI xuống"));
		await last("orderTopics", { topics: [ENGINEERING, AI] });
		await page.user.click(await button("Đưa Engineering lên"));
		await last("orderTopics", { topics: [ENGINEERING, AI] });
		await page.user.click(await button("Tùy chọn cho AI"));
		await page.user.click(await item("Đổi tên"));
		const field = (await page.screen.findAllByLabelText("Tên chủ đề"))[0]!;
		await page.user.clear(field);
		await page.user.type(field, "Trí tuệ{Enter}");
		await last("renameTopic", { topic: AI, name: "Trí tuệ" });
		await page.user.click(await button("Tùy chọn cho AI"));
		await page.user.click(await item("Gộp vào chủ đề khác"));
		await page.user.click(await button("Gộp"));
		await last("mergeTopic", { topic: AI, into: ENGINEERING });
		await page.user.click(await button("Tùy chọn cho AI"));
		await page.user.click(await item("Xóa chủ đề"));
		await page.screen.findByText(/6 bài vẫn còn trong thư viện/);
		await page.user.click(await button("Xóa"));
		await last("removeTopic", { topic: AI });
	});
});

describe("a post", () => {
	it("draws its text safely: notes set apart, pictures from the library alone, no raw HTML", async () => {
		await opened({ piece: BOATS.post });
		await waitFor(() => assert.ok(document.querySelector("[data-blogs-text] img") !== null));
		const text = document.querySelector("[data-blogs-text]")!;
		assert.deepEqual(
			[...text.querySelectorAll<HTMLElement>("[data-blogs-note]")].map((note) =>
				note.getAttribute("data-blogs-note"),
			),
			["explain", "warn"],
		);
		assert.equal(text.querySelectorAll("blockquote").length, 3);
		assert.equal(text.querySelector("strong")?.textContent, "đậm");
		const pictures = [...text.querySelectorAll("img")];
		assert.deepEqual(
			pictures.map((one) => [one.alt, one.src.slice(0, 22)]),
			[["Sơ đồ", "data:image/png;base64,"]],
		);
		await waitFor(() => assert.equal(text.querySelectorAll("[data-blogs-no-image]").length, 3));
		assert.equal(text.querySelector("script"), null);
		assert.equal((window as { hacked?: boolean }).hacked, undefined);
		assert.match(text.textContent!, /<script>/);
		const links = [...text.querySelectorAll("a")].map((one) => one.getAttribute("href"));
		assert.deepEqual(links, ["https://b.example/x", "https://b.example/m.png"]);
		assert.equal(document.querySelectorAll("h1").length, 1, "its title once");
		assert.match(text.querySelector("pre")!.textContent!, /const a = 1;/);
		await page.screen.findByRole("link", { name: "Bài gốc ở x.com" });
		assert.equal(text.querySelector("p")!.textContent, "Chữ đậm và link và xấu.", "its own bylines aren't drawn");
		assert.equal(text.querySelector("hr"), null);
		assert.equal(
			document.querySelector("[data-blogs-facts]")!.textContent,
			"Binhdịch 12/12/2026đăng 10/12/20262 phút đọcx.comboats.example",
		);
		assert.deepEqual(
			[...text.querySelectorAll('[aria-hidden="true"]')].map((one) => one.textContent).filter((one) => one !== ""),
			["Sơ đồ"],
			"a picture's caption",
		);
		await page.screen.findByRole("link", { name: "Bài gốc ở boats.example" });
		await page.screen.findByText("Bài thiếu 1 ảnh");
	});

	it("is marked read by its reader; its topic, tags and removal are behind ⋯, the removal only after a yes", async () => {
		const calls = await opened({
			piece: BOATS.post,
			posts: [{ ...BOATS, topic: AI, docUrl: "https://docs.example/1" }, RUST],
			topics: [{ topic: AI, name: "AI", placed: false }],
		});
		const mark = await button("Đã đọc");
		assert.equal(mark.getAttribute("aria-pressed"), "false");
		await page.user.click(mark);
		await waitFor(() => assert.equal(mark.getAttribute("aria-pressed"), "true"));
		const more = async (name: string) => {
			await page.user.click(await button("Thêm"));
			await page.user.click(await page.screen.findByRole("menuitem", { name }));
		};
		await page.user.click(await button("Thêm"));
		assert.deepEqual(
			(await page.screen.findAllByRole("menuitem")).map((one) => one.textContent),
			["Đổi chủ đề", "Sửa thẻ", "Mở Claude Doc", "Xóa bài"],
		);
		await page.user.keyboard("{Escape}");
		await more("Sửa thẻ");
		await page.user.type(await page.screen.findByLabelText("Thêm thẻ"), "Thuyền{Enter}");
		await page.user.click(await button("Bỏ thẻ ai"));
		await page.user.keyboard("{Escape}");
		await waitFor(() => assert.equal(page.screen.queryByLabelText("Thêm thẻ"), null));
		await more("Đổi chủ đề");
		await page.user.click(await button("Chưa xếp chủ đề"));
		await waitFor(() => assert.equal(page.screen.queryByLabelText("Chủ đề mới"), null));
		await more("Xóa bài");
		await page.screen.findByText("Xóa bài này?");
		assert.ok(!calls.some(({ name }) => name === "removePost"));
		await page.user.click(await button("Xóa"));
		await waitFor(() => assert.ok(document.querySelector("[data-blogs-library]") !== null, "back at the list"));
		assert.deepEqual(calls, [
			{ name: "markRead", args: { post: BOATS.post, read: true } },
			{ name: "changeTags", args: { post: BOATS.post, add: ["Thuyền"], remove: [] } },
			{ name: "changeTags", args: { post: BOATS.post, add: [], remove: ["ai"] } },
			{ name: "changeFacts", args: { changes: [{ post: BOATS.post, topic: "" }] } },
			{ name: "removePost", args: { post: BOATS.post } },
		]);
	});

	it("offers a Viewer nothing it may not do", async () => {
		await opened({ piece: BOATS.post, ticks: ["read"] });
		await button("Đã đọc");
		assert.equal(page.screen.queryByRole("button", { name: "Thêm" }), null);
	});

	it("leads to its topic's page and to the next unread post there", async () => {
		const at = (name: string, day: number, topic: PostRow["topic"] = AI) =>
			row({ post: id(name), title: name, topic, translatedAt: `2026-01-0${day}` });
		const posts = [at("mot", 4), at("hai", 3), at("ba", 2), at("khac", 5, ENGINEERING)];
		const topics = [
			{ topic: AI, name: "AI", placed: false },
			{ topic: ENGINEERING, name: "Engineering", placed: false },
		];
		await opened({ piece: id("mot"), posts, topics, read: [id("hai")] });
		await page.screen.findByText("Bài chưa đọc tiếp theo trong AI");
		await page.user.click(await button("ba"));
		await waitFor(() => assert.equal(document.querySelector("h1")?.textContent, "ba"));
		await page.user.click(await button("AI"));
		await waitFor(() => assert.deepEqual(titles(), ["mot", "hai", "ba"]));
		assert.equal(document.querySelector('[data-blogs-topic-pick="t-ai"]')?.getAttribute("aria-pressed"), "true");
	});

	it("says so when it is gone, with the way back", async () => {
		await opened({ piece: id("khong-co") });
		await page.screen.findByText("Bài này không còn trong thư viện.");
		await page.user.click(await button("Thư viện"));
		await waitFor(() => assert.equal(titles().length, 2));
	});
});

describe("a post an agent saved, in its session", () => {
	const call = (fields: object) =>
		({
			name: "save",
			args: { kind: "cut", text: "" },
			status: "done",
			session: "s",
			...fields,
		}) as unknown as ItemCall;
	const topics = [{ topic: AI, name: "AI", placed: false }];
	const card = () => document.querySelector("[data-blogs-saved]");

	it("stands there with its topic, and opens in one press", async () => {
		await opened({ posts: [{ ...BOATS, topic: AI }], topics });
		page.render(<SavedPost call={call({ subject: { status: "saved", post: BOATS.post, title: "x" } })} />);
		await waitFor(() => assert.equal(card()?.textContent, "Thuyền nhỏĐã lưu vào thư viện · AIMở bài"));
		await page.user.click(await button("Mở bài"));
		await waitFor(() => assert.ok(page.log.moves.at(-1)!.to.includes(BOATS.post)));
	});

	it("shows nothing to who may not read the library", async () => {
		await opened({ ticks: [] });
		page.render(
			<>
				<p>phiên</p>
				<SavedPost call={call({ subject: { status: "saved", post: BOATS.post, title: "x" } })} />
			</>,
		);
		await page.screen.findByText("phiên");
		await new Promise((resolve) => setTimeout(resolve, 200));
		assert.equal(card(), null);
		assert.equal(page.screen.queryByText("Thuyền nhỏ"), null);
		assert.deepEqual(page.errors, []);
	});

	it("says a replaced one, links one that was there, finds one of an earlier version, and says a deleted one is gone", async () => {
		await opened();
		const shown = async (fields: object, text: string) => {
			page.render(<SavedPost call={call(fields)} />);
			await waitFor(() =>
				assert.ok([...document.querySelectorAll("[data-blogs-saved]")].some((one) => one.textContent === text)),
			);
		};
		// While its script runs, from its details.
		await shown({ details: { status: "updated", post: RUST.post } }, "Rust và C++Đã cập nhật trong thư việnMở bài");
		await shown({ subject: { status: "exists", post: RUST.post } }, "Đã có trong thư viện: Rust và C++");
		const args = { kind: "object", value: { source_url: "http://boats.example/blog/thuyen" } };
		await shown({ subject: null, args }, "Thuyền nhỏĐã lưu vào thư việnMở bài");
		await shown(
			{ subject: { status: "saved", post: "khong-co", title: "Bài cũ" } },
			"Bài cũBài này không còn trong thư viện.",
		);
	});
});

describe("the import", () => {
	it("imports nothing before its preview was shown, then says what it did", async () => {
		const calls = await opened();
		await page.user.click(await button("Thêm"));
		await page.user.click(await page.screen.findByRole("menuitem", { name: "Nhập từ thư mục" }));
		assert.equal(
			(await page.screen.findByLabelText<HTMLInputElement>("Thư mục hoặc file .md")).value,
			"~/Documents/blogs",
		);
		assert.ok(page.screen.queryByRole("button", { name: /^Nhập \d/ }) === null);
		await page.user.click(await button("Xem trước"));
		await page.screen.findByText("Tìm thấy 3 bài");
		await page.screen.findByText(
			/1 mới · 1 đã có · 1 đã có nhưng nội dung khác · 1 ảnh thiếu · 1 mục không đọc được/,
		);
		await page.screen.findByText(/meta\.json hỏng/);
		await button("Nhập 1 bài");
		await page.user.click(await page.screen.findByRole("checkbox"));
		await page.user.click(await button("Nhập 2 bài"));
		await page.screen.findByText("Đã nhập xong");
		assert.deepEqual(calls, [
			{ name: "previewImport", args: { folder: "~/Documents/blogs", language: "vi" } },
			{ name: "runImport", args: { folder: "~/Documents/blogs", update: true, language: "vi" } },
		]);
	});
});

describe("a new translation", () => {
	async function sheet(link: string) {
		await page.user.click(await button("Dịch bài mới"));
		await page.user.type(await page.screen.findByLabelText("Link bài viết"), link);
		const start = await button("Bắt đầu dịch");
		await waitFor(() =>
			assert.equal(start.hasAttribute("disabled") || start.getAttribute("aria-disabled") === "true", false),
		);
		await page.user.click(start);
	}

	it("starts a session on the defaults' model and opens it", async () => {
		const calls = await opened({ model: MODEL });
		await sheet("https://b.example/moi");
		await waitFor(() => assert.ok(page.log.moves.some(({ to }) => to.includes(ids.workspace("s1")))));
		assert.deepEqual(calls, [
			{ name: "findByUrl", args: { url: "https://b.example/moi", language: "vi" } },
			{
				name: "startTranslation",
				args: { url: "https://b.example/moi", language: "vi", texts: "vi", model: MODEL },
			},
		]);
	});

	it("falls back to the defaults' model when the one used last is gone, and says so", async () => {
		const calls = await opened({ model: MODEL, lastModel: { ...MODEL, model: ids.model("cu") } });
		await sheet("https://b.example/moi");
		await waitFor(() => assert.ok(page.log.moves.some(({ to }) => to.includes(ids.workspace("s1")))));
		assert.deepEqual((calls[1]?.args as { model: unknown }).model, MODEL);
	});

	it("says the model used last is gone before anything starts", async () => {
		const lastModel = { ...MODEL, model: ids.model("cu") };
		await opened({ model: MODEL, lastModel });
		await page.user.click(await button("Dịch bài mới"));
		await page.screen.findByText(/Model bạn dùng lần trước không còn ở đây/);
	});

	it("starts nothing when the model used last is gone and there is no other", async () => {
		const calls = await opened({ lastModel: { ...MODEL, model: ids.model("cu") } });
		await sheet("https://b.example/moi");
		await page.screen.findByText(/Chưa có model nào/);
		assert.equal(page.screen.queryByText(/Model bạn dùng lần trước/), null);
		assert.deepEqual(
			calls.map(({ name }) => name),
			["findByUrl"],
		);
	});

	it("starts nothing for a post the library has, a link that is none, or without a model", async () => {
		const calls = await opened();
		await sheet("khong phai link");
		await page.screen.findByText(/Link phải là địa chỉ web đầy đủ/);
		const field = await page.screen.findByLabelText("Link bài viết");
		await page.user.clear(field);
		await page.user.type(field, "https://b.example/moi{Enter}");
		await page.screen.findByText(/Chưa có model nào để dịch/);
		await page.user.clear(field);
		await page.user.type(field, "https://b.example/da-co{Enter}");
		await page.screen.findByText("Bài này đã có trong thư viện bằng ngôn ngữ này.");
		assert.ok(!calls.some(({ name }) => name === "startTranslation"));
		await page.user.click(await button("Mở bài"));
		await waitFor(() => assert.ok(document.querySelector("[data-blogs-reader]") !== null));
	});

	it("gives the request to copy", async () => {
		await opened();
		await page.user.click(await button("Dịch bài mới"));
		await page.user.type(await page.screen.findByLabelText("Link bài viết"), "https://b.example/moi");
		await page.user.click(await button("Sao chép yêu cầu"));
		await button("Đã sao chép");
		assert.match(await navigator.clipboard.readText(), /https:\/\/b\.example\/moi[\s\S]*hoan__blogs__library__rules/);
	});
});

describe("languages", () => {
	const title = () => document.querySelector("[data-blogs-library] h2")?.textContent;
	const ja = row({
		post: id("ja"),
		title: "小さい船",
		language: "ja",
		sourceUrl: BOATS.sourceUrl,
		summary: "短い話。",
	});

	it("of the plugin's texts are the person's own: English unless they or the library's past say otherwise", async () => {
		await opened({ known: "" });
		await waitFor(() => assert.equal(title(), "Blog library"));
		await page.screen.findByText("Binh");
		await page.screen.findByText("Dec 12, 2026");
		await page.user.click(await button("More"));
		await page.user.click(await page.screen.findByRole("menuitem", { name: "Display language" }));
		await page.screen.findByText(/The rest of Pi doesn't change/);
		await page.user.click(await button(/Display language/));
		await page.user.click(await page.screen.findByText("Tiếng Việt"));
		await waitFor(() => assert.equal(title(), "Thư viện blog"));
		assert.deepEqual(page.errors, []);
	});

	it("of the posts: a mark where there is more than one, the way from one to the other, the text said to be in its own", async () => {
		await opened({ posts: [BOATS, ja] });
		await page.screen.findByText("Tiếng Nhật");
		await page.user.click(await button("小さい船"));
		await waitFor(() => assert.ok(document.querySelector("[data-blogs-text]") !== null));
		const text = document.querySelector("[data-blogs-text]")!;
		assert.deepEqual([text.getAttribute("lang"), text.getAttribute("dir")], ["ja", "ltr"]);
		await page.user.click(await button("Tiếng Việt"));
		await waitFor(() => assert.equal(document.querySelector("h1")?.textContent, "Thuyền nhỏ"));
	});

	it("run right to left where they do, without a mark while there is one language alone", async () => {
		await opened({ piece: id("ar"), posts: [row({ post: id("ar"), title: "قارب صغير", language: "ar" })] });
		await waitFor(() => assert.equal(document.querySelector("[data-blogs-text]")?.getAttribute("dir"), "rtl"));
		assert.equal(page.screen.queryByText(/Tiếng Ả Rập/), null);
	});

	it("a translation is asked for in another one, named or by its tag", async () => {
		const calls = await opened({ model: MODEL });
		await page.user.click(await button("Dịch bài mới"));
		await page.user.type(await page.screen.findByLabelText("Link bài viết"), "https://b.example/moi");
		await page.user.click(await page.screen.findByRole("combobox", { name: "Ngôn ngữ của bài dịch" }));
		await page.user.click(await page.screen.findByRole("option", { name: "Ngôn ngữ khác…" }));
		assert.ok((await button("Bắt đầu dịch")).hasAttribute("disabled"));
		await page.user.type(await page.screen.findByLabelText("Mã ngôn ngữ"), "eu-ES");
		await page.user.click(await button("Bắt đầu dịch"));
		await waitFor(() => assert.equal(calls.length, 2));
		assert.deepEqual(calls[1]?.args, { url: "https://b.example/moi", language: "eu", texts: "vi", model: MODEL });
	});

	it("the library's own and its notes for the agents are set by who may edit", async () => {
		const calls = await opened();
		await page.user.click(await button("Thêm"));
		await page.user.click(await page.screen.findByRole("menuitem", { name: "Cài đặt thư viện" }));
		await page.user.click(await page.screen.findByRole("combobox", { name: "Dịch sang" }));
		await page.user.click(await page.screen.findByRole("option", { name: "Tiếng Nhật" }));
		await page.user.type(await page.screen.findByLabelText("Dặn agent khi dịch"), "Xưng mình.");
		await page.user.click(await button("Lưu"));
		await waitFor(() =>
			assert.deepEqual(calls, [{ name: "changeSettings", args: { language: "ja", notes: "Xưng mình." } }]),
		);
	});
});

it("opens from an entry in the coding app's rail, whatever things the rail shows", async () => {
	await opened({ address: `/?app=${CodingApp}` });
	await page.user.click(await button("Thư viện blog"));
	await waitFor(() => assert.match(location.href, new RegExp(`t/${library}`)));
	assert.deepEqual(page.errors, []);
});

describe("a passage", () => {
	/** Selects from `from` to `to` (nodes of the page), as a person's selection ends. */
	function select(from: Node, to: Node = from) {
		const selection = document.getSelection()!;
		const range = document.createRange();
		range.setStart(from, 0);
		range.setEnd(to, to.childNodes.length);
		selection.removeAllRanges();
		selection.addRange(range);
		document.dispatchEvent(new Event("selectionchange"));
	}
	const bar = () => document.querySelector("[data-blogs-passage-bar]");
	const text = async () => {
		await waitFor(() => assert.ok(document.querySelector("[data-blogs-text] pre") !== null));
		return document.querySelector("[data-blogs-text]")!;
	};
	const chats = (calls: Calls) => calls.filter(({ name }) => name === "openChat").map(({ args }) => args);

	it("offers its two actions while it is selected, and asks for no chat by that alone", async () => {
		const calls = await opened({ piece: BOATS.post, model: MODEL });
		const note = (await text()).querySelector("[data-blogs-note]")!;
		select(note);
		await button("Giải thích");
		await button("Hỏi AI");
		await page.user.click(await button("Sao chép"));
		await button("Đã sao chép");
		assert.match(await navigator.clipboard.readText(), /Giải thích: dễ hiểu/);
		await page.user.keyboard("{Escape}");
		await waitFor(() => assert.ok(bar() === null, "Escape puts it away"));
		assert.equal(document.getSelection()!.isCollapsed, false, "the selection stays, to copy");
		select(note);
		await new Promise((resolve) => setTimeout(resolve, 300));
		assert.ok(bar() === null, "the same selection stays put away");
		document.getSelection()!.removeAllRanges();
		document.dispatchEvent(new Event("selectionchange"));
		select(note);
		await button("Giải thích");
		document.getSelection()!.removeAllRanges();
		document.dispatchEvent(new Event("selectionchange"));
		await waitFor(() => assert.ok(bar() === null, "gone with the selection"));
		select(document.querySelector("h1")!);
		await new Promise((resolve) => setTimeout(resolve, 300));
		assert.ok(bar() === null, "nothing for a selection outside the text");
		assert.deepEqual(chats(calls), []);
		assert.deepEqual(page.errors, []);
	});

	it("is reached by Tab from the text", async () => {
		await opened({ piece: BOATS.post, model: MODEL });
		select((await text()).querySelector("p")!);
		await button("Giải thích");
		await page.user.keyboard("{Tab}");
		assert.equal(document.activeElement?.textContent, "Giải thích");
		await page.user.keyboard("{Tab}");
		assert.equal(document.activeElement?.textContent, "Hỏi AI");
		await page.user.keyboard("{Tab}");
		assert.equal(document.activeElement?.textContent, "Sao chép");
	});

	it("is sent to be explained with its words, its heading and whether it is code", async () => {
		// The chat stays on its way: only what is asked counts here.
		const calls = await opened({ piece: BOATS.post, model: MODEL, chat: () => onItsWay.promise });
		const at = await text();
		select(at.querySelector("[data-blogs-note]")!);
		await page.user.click(await button("Giải thích"));
		await page.screen.findByRole("complementary", { name: "Trò chuyện" });
		assert.ok(bar() === null, "the bar goes once it was pressed");
		select(at.querySelector("pre")!);
		await page.user.click(await button("Giải thích"));
		await waitFor(() => assert.equal(chats(calls).length, 2));
		const [first, second] = chats(calls) as {
			explain: { text: string; code: boolean; heading: string; cut: boolean };
			model: unknown;
		}[];
		assert.match(first!.explain.text, /Giải thích: dễ hiểu/);
		assert.deepEqual([first!.explain.code, first!.explain.cut, first!.explain.heading], [false, false, "Phần một"]);
		assert.deepEqual(first!.model, MODEL);
		assert.match(second!.explain.text, /const a = 1;/);
		assert.equal(second!.explain.code, true);
	});

	it("to ask about sends nothing: it opens the chat alone", async () => {
		const calls = await opened({ piece: BOATS.post, model: MODEL, chat: () => onItsWay.promise });
		select((await text()).querySelector("p")!);
		await page.user.click(await button("Hỏi AI"));
		await page.screen.findByRole("complementary", { name: "Trò chuyện" });
		assert.deepEqual(chats(calls), [{ post: BOATS.post, texts: "vi", model: MODEL }]);
	});
});

describe("the chat", () => {
	it("opens beside the post and closes from the reader's bar", async () => {
		await opened({ piece: BOATS.post, model: MODEL, chat: () => onItsWay.promise });
		await page.user.click(await button("Trò chuyện"));
		await page.screen.findByRole("complementary", { name: "Trò chuyện" });
		await page.screen.findByText("Đang mở cuộc trò chuyện…");
		await page.user.click(await button("Đóng trò chuyện"));
		await waitFor(() => assert.ok(page.screen.queryByRole("complementary") === null));
	});

	it("is a sheet on a phone, which Back closes", async () => {
		await opened({ piece: BOATS.post, model: MODEL, chat: () => onItsWay.promise, phone: true });
		await page.user.click(await button("Trò chuyện"));
		await waitFor(() => assert.ok(document.querySelector('[data-blogs-chat="sheet"]') !== null));
		page.back();
		await waitFor(() => assert.ok(document.querySelector('[data-blogs-chat="sheet"]') === null));
		assert.equal((await button("Trò chuyện")).getAttribute("aria-expanded"), "false");
	});

	it("says there is no model, or why it was refused, with another try", async () => {
		let answers = 0;
		const calls = await opened({
			piece: BOATS.post,
			chat: async () => {
				answers++;
				if (answers === 1) return { kind: "noModel" };
				throw forbidden("blogs: no", { message: { namespace: "hoan.blogs", key: "noChat", params: [] } });
			},
		});
		await page.user.click(await button("Trò chuyện"));
		await page.screen.findByText(/Chưa có model nào để trò chuyện/);
		await page.user.click(await button("Thử lại"));
		await page.screen.findByText(/Bạn không tạo được phiên trò chuyện ở đây/);
		assert.equal(calls.filter(({ name }) => name === "openChat").length, 2);
	});

	it("asks for another once when its session can't be read any more, and never again and again", async () => {
		// The stand-in's page sees no session: each it opens is gone.
		const calls = await opened({ piece: BOATS.post, model: MODEL });
		await page.user.click(await button("Trò chuyện"));
		await page.screen.findByText("Cuộc trò chuyện này không còn mở được.");
		assert.equal(calls.filter(({ name }) => name === "openChat").length, 2);
	});
});
