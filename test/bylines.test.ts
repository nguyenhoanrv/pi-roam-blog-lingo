// The lines the reader leaves out of a post's opening, in the shapes real posts have, and the near misses that stay.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isByline, withoutBylines } from "../bylines.ts";

const POST = {
	title: "Oars vs Sails — Bản dịch tiếng Việt",
	author: "Ann Lee (@example)",
	sourceUrl: "https://x.com/example/status/1",
	alternateUrls: ["https://www.b.example/blog/oars-vs-sails/"],
};
const OWN = "[Bài gốc](https://x.com/example/status/1)";

describe("a byline", () => {
	it("is any mix of date, handle, author, reading time and the post's own address", () => {
		for (const line of [
			"Dec 21, 2026 · @someone",
			"Dec 15, 2026 @someone",
			`16/12/2026 · Ann Lee · ${OWN}`,
			`10 tháng 12, 2026 · Ann Lee · [Bài gốc trên X](https://twitter.com/example/status/1?s=20) · [Bài gốc trên Blog](https://b.example/blog/oars-vs-sails)`,
			"*Thời gian đọc: 13 phút*",
			"*Thời gian đọc: khoảng 8 phút.*",
			"Tác giả: Ann Lee · Đăng ngày 02/12/2026 trên blog Bến Nhỏ",
			"Tác giả: Ann Lee · Đăng ngày 23/09/2026 · Thời gian đọc khoảng 15 phút",
			`Nov 25, 2026 · Tác giả: Ann Lee, Bo Chi, Cy Do, Di En, Em Pham · Bài gốc: [b.example/blog/oars-vs-sails](https://www.b.example/blog/oars-vs-sails)`,
			`Nov 19, 2026 · Tác giả gốc: Ann Lee · ${OWN}`,
			`Aug 18, 2026 · Ann Lee, The Harbour Weekly · ${OWN}`,
			`14/12/2026 · [Ann Lee](https://x.com/example) (Engineer, ex-Acme) · ${OWN} · 9 phút đọc`,
			"Dec 16, 2026 · Ann Lee · https://x.com/example/status/1",
			`*Tác giả: Ann ([@example](https://x.com/example)) · 10/12/2026 · ${OWN}*`,
			"**Tác giả:** Ann ([@example](https://x.com/example), ex-Acme) · **Đăng:** 02/12/2026 · **Nguồn:** bài viết trên X, phần cuối của một loạt.",
			"*Oars vs Sails · 8 phút đọc*",
			"Dec 2, 2026 · @someone\n16/12/2026 · Ann Lee",
		])
			assert.equal(isByline(line, POST), true, line);
	});

	it("is a short credit that links to the post's own address", () => {
		assert.equal(
			isByline("Bài gốc: [Oars vs Sails](https://x.com/example/status/1) — Ann Lee, The Blog, 03/02/2016.", POST),
			true,
		);
		assert.equal(isByline(`Dịch và phân tích bài blog "Oars vs Sails: a. b" của Ann Lee (MIT) · ${OWN}`, POST), true);
	});

	it("is nothing that says more", () => {
		for (const line of [
			"Ann Lee",
			"Oars vs Sails",
			"Hôm nay chúng tôi hạ thủy chiếc thuyền đầu tiên.",
			"*Lời dẫn của tác giả:* Mình đóng thuyền từ hồi còn đi học.",
			"*Đóng lại con thuyền cũ, mỗi lần thay một tấm ván.*",
			"*Bài này là bản dịch có ghi chú. Người dịch chưa thử hết các bước.*",
			`Bản dịch này kèm giải thích. Đọc bản tiếng Anh ở ${OWN}`,
			`*Tiêu đề gốc: “Oars vs Sails” (Chèo so với Buồm) · Thời gian đọc: 26 phút*`,
			"Dec 21, 2026 là ngày chúng tôi chuyển sang buồm.",
			"16/12/2026 · Chúng tôi chuyển sang buồm",
			"Dec 3, 2026 · Ann Lee · [Bài khác](https://b.example/blog/khac)",
			"Xem [bài gốc](https://x.com/example/status/1) để có đủ hình.",
			"> Dec 21, 2026 · @someone",
			"- 16/12/2026",
			"![Ảnh bìa](images/01.jpg)",
			"Bài đăng của Ann (@example) trên X có một câu mở đầu và ba tấm hình, đăng tối 15/12/2026.",
			"Tác giả: Ann Lee. Cô viết về thuyền từ 2012.",
			"Dec 21, 2026\n---",
		])
			assert.equal(isByline(line, POST), false, line);
	});
});

describe("a post's opening", () => {
	it("loses its bylines, a rule they leave at the top, and nothing else", () => {
		const text = `Dec 15, 2026 @someone\n\n14/12/2026 · Ann Lee · ${OWN}\n\n---\n\nMở bài.\n\n---\n\nThân bài.`;
		const { markdown, hidden } = withoutBylines(text, POST);
		assert.equal(markdown.trim(), "Mở bài.\n\n---\n\nThân bài.");
		assert.equal(hidden.length, 3);
	});

	it("keeps a rule under a line that stays, and finds a byline under the first heading and after a picture", () => {
		const noted = withoutBylines("Dec 1, 2026 · @someone\n\n*Bài dịch kèm giải thích.*\n\n---\n\nChữ", POST);
		assert.equal(noted.markdown.trim(), "*Bài dịch kèm giải thích.*\n\n---\n\nChữ");
		const under = withoutBylines(
			"![b](images/1.png)\n\n## Mở đầu\nTác giả: Ann Lee · Đăng ngày 23/09/2026\n\nChữ",
			POST,
		);
		assert.equal(under.markdown, "![b](images/1.png)\n\n## Mở đầu\n\nChữ");
	});

	it("is only the opening: the same line further in, under a later heading or in code stays", () => {
		const line = "Dec 21, 2026 · @someone";
		for (const text of [
			`${Array.from({ length: 8 }, (_, at) => `Đoạn ${at}`).join("\n\n")}\n\n${line}`,
			`## Một\n\nChữ\n\n## Hai\n\n${line}`,
			`Chữ\n\n\`\`\`\n${line}\n\n${line}\n\`\`\``,
		])
			assert.deepEqual(withoutBylines(text, POST), { markdown: text, hidden: [] });
	});
});
