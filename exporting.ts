// Posts written out as they came in: a folder each with `index.md`, `images/…` and `meta.json`, so another import (or
// any other program) reads them. Only new folders are made: one already there is left alone and said.
import { appendedPath, type Context, parentPath } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { ExportResult, PostRow } from "./contract.ts";
import { shownTitle } from "./own.ts";
import { done, type PostImage } from "./reading.ts";
import { folded } from "./words.ts";

/** What an export writes of a post. */
type Exported = {
	readonly row: PostRow;
	/** Its topic's name. */
	readonly topic: string;
	readonly markdown: string;
	readonly images: readonly PostImage[];
};

/** Writes `posts`, each read by `read` as its turn comes, into folder `folder` on `env`, made when it isn't there. */
export async function exported(
	env: ExecutionEnv,
	folder: string,
	posts: readonly PostRow[],
	read: (row: PostRow) => Promise<Exported>,
	context: Context,
): Promise<ExportResult> {
	done(await env.createDir(folder, { recursive: true }, context), folder);
	const written: string[] = [];
	const skipped: string[] = [];
	const names = new Set<string>();
	for (const row of posts) {
		const name = freeName(folderName(shownTitle(row.title)), names);
		names.add(name);
		const at = appendedPath(folder, name)!;
		// `fileInfo` reads a link as one: what is there, a link leading nowhere too, is never written through.
		const there = await env.fileInfo(at, context);
		if (there.ok) {
			skipped.push(name);
			continue;
		}
		if (there.error.code !== "not_found") done(there, at);
		const { markdown, images, topic } = await read(row);
		done(await env.createDir(at, { recursive: true }, context), at);
		for (const { path, base64 } of images) {
			// The path was normalised when the picture was kept: below the post's folder.
			const file = appendedPath(at, path)!;
			done(await env.createDir(parentPath(file)!, { recursive: true }, context), file);
			done(await env.writeFile(file, Buffer.from(base64, "base64"), context), file);
		}
		const meta = appendedPath(at, "meta.json")!;
		done(await env.writeFile(meta, `${JSON.stringify(metaOf(row, topic), null, 2)}\n`, context), meta);
		const index = appendedPath(at, "index.md")!;
		done(await env.writeFile(index, markdown, context), index);
		written.push(name);
	}
	return { folder, written, skipped };
}

function metaOf(row: PostRow, topic: string) {
	const facts = {
		title: row.title,
		source_url: row.sourceUrl,
		// One address as the import folders write it, more as a list.
		source_url_alternate: row.alternateUrls.length > 1 ? row.alternateUrls : (row.alternateUrls[0] ?? ""),
		author: row.author,
		published_at: row.publishedAt,
		translated_at: row.translatedAt,
		claude_doc_url: row.docUrl,
		topic,
		summary: row.summary,
		language: row.language,
	};
	return {
		...Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== "")),
		...(row.tags.length === 0 ? {} : { tags: row.tags }),
		...(row.missing.length === 0 ? {} : { missing_images: row.missing.map((one) => one.path) }),
	};
}

/** `title` as a folder's name every system takes. */
function folderName(title: string): string {
	const name = folded(title)
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80)
		.replace(/-+$/, "");
	return name === "" ? "post" : name;
}

function freeName(name: string, taken: ReadonlySet<string>): string {
	if (!taken.has(name)) return name;
	let at = 2;
	while (taken.has(`${name}-${at}`)) at++;
	return `${name}-${at}`;
}
