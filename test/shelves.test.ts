// How the front page arranges posts, and what its lines say: pure.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import type { PostId, PostRow, TopicId, TopicRow } from "../contract.ts";
import { dayAt, dayIn } from "../dates.ts";
import { modelToStart } from "../models.ts";
import { shownAuthor, topicKey } from "../own.ts";
import { translationRequest } from "../request.ts";
import { byMonth, bySize, inOrder, inOtherLanguages, minutesOf, newestFirst, nextUnread } from "../shelves.ts";
import { wordsIn } from "../words.ts";

const row = (post: string, translatedAt: string, savedAt = 1) =>
	({ post, translatedAt, savedAt }) as unknown as PostRow;

it("puts the newest translated first, of one day the newest saved, and gathers them by month", () => {
	const posts = [
		row("old", "2016-02-03"),
		row("first", "2026-12-14", 1),
		row("later", "2026-12-14", 2),
		row("mid", "2026-12-01", 9),
	];
	const names = (rows: readonly { readonly post: PostId }[]) => rows.map(({ post }) => String(post));
	assert.deepEqual(names(newestFirst(posts)), ["later", "first", "mid", "old"]);
	const months = byMonth(newestFirst(posts).map((one) => ({ row: one })));
	assert.deepEqual(
		months.map(({ month, posts }) => [month, posts.length]),
		[
			["2026-12", 3],
			["2016-02", 1],
		],
	);
});

it("takes a day of the calendar alone", () => {
	assert.deepEqual(
		["2026-02-28", " 2026-02-28T10:00:00Z", "2026-02-30", "28/02/2026", "2026-02", "2026-02-281", ""].map(dayIn),
		["2026-02-28", "2026-02-28", "", "", "", "", ""],
	);
	assert.equal(dayAt(new Date(2026, 0, 5, 23, 59).getTime()), "2026-01-05");
});

it("counts words, by signs where a script has no spaces, and never answers no minute", () => {
	assert.equal(wordsIn(" một hai\n ba "), 3);
	assert.equal(wordsIn(""), 0);
	assert.equal(wordsIn("a — b · c"), 3, "a mark alone is no word");
	// About 500 signs a minute for Chinese and Japanese, 1,100 letters for Thai; words for Korean and Arabic.
	assert.equal(minutesOf(wordsIn("春".repeat(5000))), 10);
	assert.equal(minutesOf(wordsIn("ก".repeat(11000))), 10);
	assert.equal(wordsIn("작은 배 세 척"), 4);
	assert.equal(wordsIn("ثلاثة قوارب صغيرة"), 3);
	assert.equal(wordsIn("Rust入門"), 2);
	assert.deepEqual([minutesOf(0), minutesOf(230), minutesOf(4600)], [1, 1, 20]);
});

it("knows two names of one topic, and shortens authors for a line of facts", () => {
	assert.equal(topicKey("  Đời  Sống"), topicKey("doi song"));
	assert.notEqual(topicKey("AI"), topicKey("AI agent"));
	assert.deepEqual(shownAuthor("Ann Lee (@example_00)"), { name: "Ann Lee", others: false });
	assert.deepEqual(shownAuthor("Ann, Bob, Cy"), { name: "Ann", others: true });
	assert.deepEqual(shownAuthor("(@someone)"), { name: "(@someone)", others: false });
	assert.deepEqual(shownAuthor(""), { name: "", others: false });
});

it("names the chosen topic in the request, and none where the agent chooses", () => {
	const asked = { url: "https://b.example/a", language: "vi" };
	assert.match(translationRequest({ ...asked, topic: "AI" }, "vi"), /chủ đề “AI”/);
	assert.doesNotMatch(translationRequest(asked, "vi"), /chủ đề/);
});

it("puts topics a person placed first, the others by their posts, and lets small ones share a row", () => {
	const topic = (id: string, placed = false): TopicRow => ({ topic: id as TopicId, name: id, placed });
	const under = (...topics: readonly string[]) => topics.map((topic) => ({ topic }) as unknown as PostRow);
	const names = (rows: readonly TopicRow[]) => rows.map(({ name }) => name).join("");
	assert.equal(names(inOrder([topic("d"), topic("c"), topic("b"), topic("a")], under("b", "b", "d"))), "bdac");
	assert.equal(names(inOrder([topic("z", true), topic("a"), topic("b")], under("b", "b", "a"))), "zba");
	const sized = [5, 2, 1, 3, 1].map((count) => ({ items: Array.from({ length: count }) }));
	assert.deepEqual(
		bySize(sized).map(({ small, topics }) => [small, topics.length]),
		[
			[false, 1],
			[true, 2],
			[false, 1],
			[true, 1],
		],
	);
});

it("goes on to the next unread post under a topic, round from the end, and to none under no topic", () => {
	const under = (post: string, day: string, topic = "t") => ({ ...row(post, day), topic }) as PostRow;
	const posts = [
		under("a", "2026-03-01"),
		under("b", "2026-02-01"),
		under("c", "2026-01-01"),
		under("x", "2026-02-15", ""),
	];
	const next = (at: number, ...read: readonly string[]) =>
		nextUnread(posts[at]!, posts, new Set(read as PostId[]))?.post;
	assert.deepEqual(
		[next(0), next(0, "b"), next(2), next(1, "a", "c"), next(3)],
		["b", "c", "a", undefined, undefined],
	);
});

it("knows the other translations of one original, by any of its addresses", () => {
	const post = (name: string, language: string, sourceUrl: string, ...alternateUrls: readonly string[]) =>
		({ post: name, language, sourceUrl, alternateUrls }) as unknown as PostRow;
	const vi = post("vi", "vi", "https://b.example/a", "https://x.com/example/1");
	const posts = [
		vi,
		post("ja", "ja", "https://twitter.com/example/1"),
		post("en", "en", "https://b.example/b"),
		post("none", "en", ""),
	];
	assert.deepEqual(
		inOtherLanguages(vi, posts).map((one) => String(one.post)),
		["ja"],
	);
	assert.deepEqual(inOtherLanguages(posts[3]!, posts), []);
});

it("starts a translation on the model chosen last while it is offered, else on the usual one, saying so", () => {
	const choice = (provider: string, model: string, thinking = "off") => ({ provider, model, thinking }) as ModelChoice;
	const offered = [{ provider: "p", models: [{ model: "small" }, { model: "large" }] }] as unknown as ProviderRows[];
	const usual = choice("p", "small");
	const last = choice("p", "large", "high");
	assert.deepEqual(modelToStart(last, offered, usual), { model: last, gone: false }, "its thinking level too");
	assert.deepEqual(modelToStart(null, offered, usual), { model: usual, gone: false });
	assert.deepEqual(modelToStart(choice("p", "old"), offered, usual), { model: usual, gone: true });
	assert.deepEqual(
		modelToStart(choice("q", "large"), offered, usual),
		{ model: usual, gone: true },
		"its provider gone",
	);
	assert.deepEqual(modelToStart(last, [], null), { model: null, gone: true });
});
