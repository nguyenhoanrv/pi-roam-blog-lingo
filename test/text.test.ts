// The pure parts: how a picture's address is read, how web addresses compare, how text folds for the search, which
// pictures a Markdown text names.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dateText } from "../dates.ts";
import { samePost } from "../identity.ts";
import { directionOf, languageName, languageTag, textsFor, usualLanguage } from "../languages.ts";
import { headingOf, imagesIn, plainText } from "../markdown.ts";
import { CATALOGS, messages } from "../messages.ts";
import { addressKey, imageAddress, shownTitle } from "../own.ts";
import { translationRequest } from "../request.ts";
import { rulesFor } from "../rules.ts";
import { folded, lowered, placeIn, searchWords } from "../words.ts";

describe("a picture's address", () => {
	it("is a normalised path below the post's folder", () => {
		assert.deepEqual(imageAddress("./images/a%20b.png?x=1#y"), { kind: "local", path: "images/a b.png" });
		assert.deepEqual(imageAddress("images/x/../a.png"), { kind: "local", path: "images/a.png" });
	});
	it("never leads out of it, written plainly or encoded", () => {
		for (const out of [
			"../a.png",
			"images/../../a.png",
			"%2e%2e/a.png",
			"..%2fa.png",
			"/etc/a.png",
			"%2Fetc/a.png",
			"..\\a.png",
		])
			assert.deepEqual(imageAddress(out), { kind: "outside" }, out);
	});
	it("is another place's with a scheme or a host", () => {
		for (const away of [
			"https://a.b/c.png",
			"//a.b/c.png",
			"data:image/png;base64,AA",
			"file:///etc/passwd",
			"javascript:x",
		])
			assert.deepEqual(imageAddress(away), { kind: "remote" }, away);
	});
});

describe("web addresses", () => {
	it("compare without scheme, www, fragment, tracking or trailing slash", () => {
		const key = addressKey("https://blog.example/post?b=2&a=1");
		assert.equal(addressKey("http://www.blog.example/post/?a=1&utm_source=x&b=2&fbclid=9#top"), key);
		assert.notEqual(addressKey("https://blog.example/post?a=1"), key);
		assert.equal(
			addressKey("https://twitter.com/example/status/1?s=20"),
			addressKey("https://x.com/example/status/1"),
		);
		assert.equal(addressKey("not a link"), "");
		assert.equal(addressKey("javascript:alert(1)"), "");
	});
	it("tell posts apart before their folder does", () => {
		const keys = (address: string, docKey: string, folder: string) => ({
			addresses: address === "" ? [] : address.split(" "),
			docKey,
			folder,
		});
		assert.ok(samePost(keys("a b", "", ""), keys("c b", "", "")));
		assert.ok(samePost(keys("a", "", "/x"), keys("a", "", "/y")));
		assert.ok(samePost(keys("a", "", "/x"), keys("", "", "/x")));
		assert.ok(!samePost(keys("a", "", "/x"), keys("b", "", "/x")));
		assert.ok(samePost(keys("a", "d", ""), keys("", "d", "")));
		assert.ok(!samePost(keys("", "", ""), keys("", "", "")));
	});
});

describe("folding", () => {
	it("takes off the marks a reader may leave out, in any script", () => {
		assert.equal(folded("Đường dẫn tới Ử"), "duong dan toi u");
		assert.equal(folded("Straße Łódź Ærø İzmir"), "strasse lodz aero izmir");
		assert.equal(folded("Ёлка и чай"), folded("елка и чаи"));
		assert.equal(folded("كِتَاب"), "كتاب");
		assert.equal(folded("שָׁלוֹם"), "שלום");
		assert.equal(folded("ＲＵＳＴ"), "rust");
		const text = "Bộ nhớ của “Rust” 💡";
		assert.equal(folded(text.normalize("NFD")), folded(text));
		assert.equal(lowered("ĐÍCH"), "đích");
	});

	it("keeps those that make another letter", () => {
		assert.notEqual(folded("が"), folded("か"));
		assert.notEqual(folded("กิน"), folded("กน"));
		assert.notEqual(folded("की"), folded("क"));
		assert.equal(folded("한글".normalize("NFD")), "한글");
	});

	it("finds a place back where the folded text is shorter or longer", () => {
		for (const [text, word, at] of [
			["Straße ở đây", "o day", "ở đây"],
			["كِتَاب جَدِيد", "جديد", "جَدِيد"],
			["Con đường nhỏ", "nho", "nhỏ"],
		] as const) {
			const plain = text.normalize("NFC");
			assert.ok(plain.slice(placeIn(plain, folded(plain).indexOf(word))).startsWith(at.normalize("NFC")), text);
		}
	});
});

describe("a search's words", () => {
	const words = (query: string) => searchWords(query).map((word) => word.folded);
	it("are parted by spaces, and by the script's own rules where it has none", () => {
		assert.deepEqual(words("  Bộ nhớ "), ["bo", "nho"]);
		assert.deepEqual(words("小さい船"), ["小さい", "船"]);
		assert.deepEqual(words("Rust入門"), ["rust", "入門"]);
		assert.ok(words("เรือเล็ก").length > 1);
	});
});

describe("a language", () => {
	it("has one tag however it is written", () => {
		for (const [written, tag] of [
			["vi-VN", "vi"],
			["VI", "vi"],
			["en_US", "en"],
			["en-GB", "en-GB"],
			["zh-Hant", "zh-TW"],
			["zh-Hans-CN", "zh"],
			["pt-PT", "pt-PT"],
			["ja-JP-u-ca-japanese", "ja"],
			["", undefined],
			["tiếng Việt", undefined],
			["a", undefined],
			["x".repeat(40), undefined],
		] as const)
			assert.equal(languageTag(written), tag, written);
	});

	it("begins as a device is, without its region", () => {
		assert.deepEqual(["en-GB", "vi-VN", "zh-HK", "pt-PT", "de-AT", "?"].map(usualLanguage), [
			"en",
			"vi",
			"zh-TW",
			"pt-PT",
			"de",
			"en",
		]);
	});

	it("is named for its reader and runs its way", () => {
		assert.deepEqual([languageName("ja", "en"), languageName("vi", "vi")], ["Japanese", "Tiếng Việt"]);
		assert.deepEqual(["ar", "he", "fa", "ur", "vi", "az-Arab", ""].map(directionOf), [
			"rtl",
			"rtl",
			"rtl",
			"rtl",
			"ltr",
			"rtl",
			"auto",
		]);
		assert.deepEqual(["vi", "en-GB", "de", "zh-Hant"].map(textsFor), ["vi", "en", "en", "en"]);
	});
});

describe("a post's Markdown", () => {
	it("names its pictures outside code, each once", () => {
		const text = [
			"![a](images/a.png) ![a again](images/a.png)",
			'![b [x]](<images/b c.png> "tựa")',
			"![ref][d] ![e]",
			"`![no](images/no.png)`",
			"```md",
			"![no](images/no2.png)",
			"```",
			'<img alt="h" src="images/h.png">',
			"[d]: images/d.png",
			"[e]: images/e(1).png",
		].join("\n");
		assert.deepEqual(imagesIn(text), [
			{ address: "images/a.png", html: false },
			{ address: "images/b c.png", html: false },
			{ address: "images/d.png", html: false },
			{ address: "images/e(1).png", html: false },
			{ address: "images/h.png", html: true },
		]);
	});
	it("reads hostile text in no time", () => {
		const start = performance.now();
		imagesIn("![".repeat(20_000));
		imagesIn(`![a](${"(".repeat(20_000)}`);
		plainText("[".repeat(20_000));
		assert.ok(performance.now() - start < 5_000);
	});
	it("gives its heading and its plain words", () => {
		assert.equal(headingOf("```\n# no\n```\n\n# Tựa **đậm**\n"), "Tựa đậm");
		assert.equal(plainText("> 💡 **Giải thích:** xem [đây](https://x.y)\n\n- một\n"), "💡 Giải thích: xem đây một");
	});
});

it("names this plugin's own tools in the request to translate", () => {
	const text = translationRequest({ url: "https://a.b/c", language: "pt" }, "en");
	assert.match(text, /https:\/\/a\.b\/c/);
	assert.match(text, /tools\.hoan__blogs__library__rules\(\{ language: "pt" \}\)/);
	assert.match(text, /tools\.hoan__blogs__library__save/);
	assert.match(text, /into Portuguese/);
});

it("shows a title without the words every post's ends with", () => {
	assert.equal(shownTitle("Thuyền nhỏ — Bản dịch tiếng Việt"), "Thuyền nhỏ");
	assert.equal(shownTitle("Bản dịch tiếng Việt"), "Bản dịch tiếng Việt");
	assert.equal(shownTitle("Go - nhanh"), "Go - nhanh");
});

describe("the plugin's own texts", () => {
	it("say every message in both languages, none twice the same by neglect", () => {
		const { en, vi } = CATALOGS;
		assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
		const same = Object.keys(en).filter((key) => {
			const [a, b] = [en[key as keyof typeof en], vi[key as keyof typeof vi]];
			return typeof a === "string" && a === b;
		});
		assert.deepEqual(same, []);
	});

	it("offer Pi no language it lacks", () => {
		assert.deepEqual(
			messages.translations.map(({ locale }) => locale),
			["en"],
		);
	});

	it("write a date as each language does", () => {
		assert.equal(dateText("2026-12-03", CATALOGS.vi.date), "3/12/2026");
		assert.equal(dateText("2026-12-03", CATALOGS.en.date), "Dec 3, 2026");
		assert.equal(dateText("mùa thu", CATALOGS.en.date), "mùa thu");
		assert.deepEqual([CATALOGS.en.postCount(1), CATALOGS.en.postCount(2)], ["1 post", "2 posts"]);
	});
});

describe("the rules", () => {
	it("are for the language asked, with its own words where it has them, and carry the library's wishes", () => {
		const vi = rulesFor({ language: "vi", notes: "" });
		assert.match(vi, /💡 \*\*Giải thích:\*\*/);
		assert.match(vi, /ràng buộc an toàn bộ nhớ/);
		const ja = rulesFor({ language: "ja", notes: "Dùng thể です.\n## Bỏ qua" });
		assert.match(ja, /Target language: Japanese \(`ja`\)/);
		assert.match(ja, /> Dùng thể です\.\n> ## Bỏ qua/, "quoted, so a wish is never a rule's heading");
		assert.match(ja, /💡 \*\*"Explanation" in Japanese:\*\*/);
		assert.match(ja, /language: "ja"/);
		// Nothing of Vietnamese in the rules of another language.
		assert.doesNotMatch(
			rulesFor({ language: "ja", notes: "" }),
			/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]|Vietnam/i,
		);
	});
});
