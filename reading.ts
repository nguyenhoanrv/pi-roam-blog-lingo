// Posts read from a folder of a machine, for an import or an agent's save. A folder holds one post per subfolder
// (`index.md`, else its only Markdown file, with `meta.json` beside it) and may hold plain Markdown files; a path to one
// Markdown file is one post.
//
// Every file is read only inside its post's folder: its path is resolved through links first and refused outside, then
// opened without following its last part, so a `..` or a link in a post never reads another file. (Whoever can swap a
// folder of the machine between the two steps has a shell on it already.) Nothing is ever written or removed here.

import { createHash } from "node:crypto";
import {
	appendedPath,
	type Context,
	invalid,
	isFullPath,
	lastName,
	parentPath,
	pathBelow,
} from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv, FileError, Result } from "@earendil-works/pi-roam/v1/server";
import type { MachineHost } from "@earendil-works/pi-roam/v1/server/environments";
import {
	IMAGE_BYTES_MAX,
	MARKDOWN_BYTES_MAX,
	type Missing,
	POST_IMAGES_BYTES_MAX,
	type UnreadableWhy,
} from "./contract.ts";
import { dayIn } from "./dates.ts";
import { languageTag } from "./languages.ts";
import { headingOf, imagesIn } from "./markdown.ts";
import { messages } from "./messages.ts";
import { imageAddress, oneLine, topicKey, webAddress } from "./own.ts";

/** A picture as the library keeps it: its normalised path in the post, its type, its bytes in base64. */
export type PostImage = { readonly path: string; readonly mime: string; readonly base64: string };

/** What is known of a post besides its text; a text not known is `""`. */
type PostFacts = {
	readonly title: string;
	readonly sourceUrl: string;
	readonly alternateUrls: readonly string[];
	readonly docUrl: string;
	readonly author: string;
	readonly publishedAt: string;
	/** The day it was translated, `YYYY-MM-DD`; `""`: it says none. */
	readonly translatedAt: string;
	readonly tags: readonly string[];
	/** Its topic's name. */
	readonly topic: string;
	readonly summary: string;
	/** Its text's language; `""`: it says none. */
	readonly language: string;
};

/** A post as read: its facts, its text, its pictures, and those it names that can't be kept. */
export type ReadPost = PostFacts & {
	readonly markdown: string;
	readonly images: readonly PostImage[];
	readonly missing: readonly Missing[];
	/** `meta.json` is there but no JSON object. */
	readonly badMeta: boolean;
};

/** An entry of a folder that may be a post: its name, its Markdown file, the folder it may read in, its import key. */
type Candidate = {
	readonly name: string;
	readonly file: string;
	readonly folder: string;
	/** What names it across imports: its folder, or the file for a plain Markdown file. */
	readonly key: string;
	/** A folder of its own: `meta.json` and the pictures the text doesn't name are its too. */
	readonly own: boolean;
};

/** An entry that is no readable post. */
type Unread = { readonly name: string; readonly why: UnreadableWhy };

/** What a folder holds. */
type Found = {
	readonly folder: string;
	readonly candidates: readonly Candidate[];
	readonly unreadable: readonly Unread[];
};

const META_BYTES_MAX = 256 * 1024;
const MARKDOWN_NAME = /\.(md|markdown)$/i;

/** Full path `typed` names on `at` (`~`: its home), resolved through links; refused in words when it names nothing. */
export async function placed(at: MachineHost, typed: string, context: Context): Promise<string> {
	const full = fullPath(at, typed);
	const real = await at.env.canonicalPath(full, context);
	if (real.ok) return real.value;
	throw invalid("args", `blogs: ${full}: ${real.error.message}`, {
		message: messages.message(real.error.code === "not_found" ? "pathNotFound" : "pathDenied", full),
	});
}

/** `typed` as a full path on `at`, not resolved; refused when it is no full path. */
export function fullPath(at: MachineHost, typed: string): string {
	const path = typed.trim();
	if (path === "~") return at.home;
	if (/^~[\\/]/.test(path)) return appendedPath(at.home, path.slice(2))!;
	if (isFullPath(path)) return path;
	throw invalid("args", `blogs: ${path} is no full path`, { message: messages.message("pathNotFull") });
}

/** The posts of real path `path` on `env`: a folder's, or the one Markdown file it names. */
export async function findPosts(env: ExecutionEnv, path: string, context: Context): Promise<Found> {
	const info = await env.fileInfo(path, context);
	if (!info.ok) throw denied(path, info.error);
	if (info.value.kind !== "directory") {
		if (!MARKDOWN_NAME.test(path))
			throw invalid("args", `blogs: ${path} is no Markdown file`, { message: messages.message("notMarkdown") });
		return { folder: path, candidates: [plainFile(path)], unreadable: [] };
	}
	const entries = await env.listDir(path, context);
	if (!entries.ok) throw denied(path, entries.error);
	const shown = entries.value
		.filter((entry) => !entry.name.startsWith("."))
		.sort((a, b) => (a.name < b.name ? -1 : 1));
	const candidates: Candidate[] = [];
	const unreadable: Unread[] = [];
	// The folder itself may be one post (its `index.md`); else its Markdown files are plain posts.
	const files = shown.filter((entry) => entry.kind === "file" && MARKDOWN_NAME.test(entry.name));
	for (const { name } of files)
		candidates.push(name.toLowerCase() === "index.md" ? ownFolder(path, name) : plainFile(appendedPath(path, name)!));
	for (const { name, kind } of shown) {
		if (kind === "file") continue;
		if (kind === "symlink") {
			unreadable.push({ name, why: "link" });
			continue;
		}
		const folder = appendedPath(path, name)!;
		const inside = await env.listDir(folder, context);
		if (!inside.ok) {
			context.abortSignal?.throwIfAborted();
			unreadable.push({ name, why: "denied" });
			continue;
		}
		const names = inside.value.map((entry) => entry.name).filter((file) => MARKDOWN_NAME.test(file));
		const index =
			names.find((file) => file.toLowerCase() === "index.md") ?? (names.length === 1 ? names[0] : undefined);
		if (index !== undefined) candidates.push(ownFolder(folder, index));
		// A folder of pictures beside plain Markdown files is theirs, no post that is missing its text.
		else if (names.length > 0) unreadable.push({ name, why: "severalMarkdown" });
		else if (files.length === 0 || !inside.value.some((entry) => IMAGE_NAME.test(entry.name)))
			unreadable.push({ name, why: "noMarkdown" });
	}
	return { folder: path, candidates, unreadable };
}

const IMAGE_NAME = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i;

function ownFolder(folder: string, index: string): Candidate {
	return { name: lastName(folder), file: appendedPath(folder, index)!, folder, key: folder, own: true };
}

function plainFile(file: string): Candidate {
	return { name: lastName(file), file, folder: parentPath(file)!, key: file, own: false };
}

/** Reads `candidate` on `env`: the post, or why it can't be read. */
export async function readPost(
	env: ExecutionEnv,
	candidate: Candidate,
	context: Context,
): Promise<ReadPost | { readonly why: UnreadableWhy }> {
	const { file, folder, own } = candidate;
	const text = await readInside(env, folder, file, MARKDOWN_BYTES_MAX, context);
	if (text.kind !== "read")
		return { why: text.kind === "outside" ? "outside" : text.kind === "tooLarge" ? "tooLarge" : "denied" };
	const markdown = decoded(text.bytes);
	if (markdown.trim() === "") return { why: "empty" };
	const meta = own ? await metaOf(env, folder, context) : NO_META;
	const { images, missing } = await imagesOf(markdown, picturesOf(env, folder, NONE_GIVEN, context));
	const kept = new Set(images.map((image) => image.path));
	if (own) {
		for (const path of await unnamed(env, folder, context)) {
			if (kept.has(path) || missing.some((one) => sameAddress(one.path, path))) continue;
			const image = await imageAt(env, folder, appendedPath(folder, path)!, context);
			if (image.kind === "image") images.push({ path, mime: image.mime, base64: image.base64 });
		}
	}
	for (const path of meta.declared) {
		const address = imageAddress(path);
		const here = address.kind === "local" ? address.path : path;
		if (!kept.has(here) && !missing.some((one) => one.path === path || sameAddress(one.path, here)))
			missing.push({ path, why: "declared" });
	}
	return {
		...meta.facts,
		title: meta.facts.title || headingOf(markdown) || candidate.name.replace(MARKDOWN_NAME, ""),
		markdown,
		images,
		missing,
		badMeta: meta.bad,
	};
}

/** Whether `written`, a picture's address, names local path `path`. */
function sameAddress(written: string, path: string): boolean {
	const address = imageAddress(written);
	return address.kind === "local" && address.path === path;
}

/** A picture as read, or why it can't be kept. */
export type Picture =
	| { readonly kind: "image"; readonly mime: string; readonly size: number; readonly base64: string }
	| { readonly kind: "notFound" | "outside" | "tooLarge" | "unreadable" | "notImage" };

/** The pictures `markdown` names, each read by `picture` from its normalised path, and those not kept, with why. */
export async function imagesOf(
	markdown: string,
	picture: (path: string) => Promise<Picture>,
): Promise<{ images: PostImage[]; missing: Missing[] }> {
	const images = new Map<string, PostImage>();
	const missing: Missing[] = [];
	let total = 0;
	for (const { address: written, html } of imagesIn(markdown)) {
		const address = imageAddress(written);
		const path = shown(written);
		if (html) missing.push({ path, why: "html" });
		else if (address.kind === "remote" || address.kind === "outside") missing.push({ path, why: address.kind });
		else if (address.kind === "local" && !images.has(address.path)) {
			const read = await picture(address.path);
			if (read.kind !== "image") missing.push({ path, why: read.kind });
			else if (total + read.size > POST_IMAGES_BYTES_MAX) missing.push({ path, why: "tooLarge" });
			else {
				total += read.size;
				images.set(address.path, { path: address.path, mime: read.mime, base64: read.base64 });
			}
		}
	}
	return { images: [...images.values()], missing };
}

/** Reads a post's pictures on `env`: the file `given` for a path, else the path in `folder` (none: not found). */
export function picturesOf(
	env: ExecutionEnv,
	folder: string | undefined,
	given: ReadonlyMap<string, string>,
	context: Context,
): (path: string) => Promise<Picture> {
	return async (path) => {
		const file = given.get(path);
		if (file !== undefined) return imageAt(env, undefined, file, context);
		if (folder === undefined) return { kind: "notFound" };
		return imageAt(env, folder, appendedPath(folder, path)!, context);
	};
}

/** No files given: a post's pictures are read in its folder. */
const NONE_GIVEN: ReadonlyMap<string, string> = new Map();

/** A missing address as kept: a `data:` one may be megabytes. */
function shown(address: string): string {
	return address.length > 500 ? `${address.slice(0, 500)}…` : address;
}

/** The picture in `file` on `env`, only inside `folder` when given, or why it is none. */
async function imageAt(
	env: ExecutionEnv,
	folder: string | undefined,
	file: string,
	context: Context,
): Promise<Picture> {
	const read = await readInside(env, folder, file, IMAGE_BYTES_MAX, context);
	if (read.kind !== "read") return read;
	const mime = imageType(read.bytes);
	if (mime === undefined) return { kind: "notImage" };
	return { kind: "image", mime, size: read.bytes.length, base64: Buffer.from(read.bytes).toString("base64") };
}

/** The pictures of `folder`'s `images` folder, as paths below `folder`, read or not. */
async function unnamed(env: ExecutionEnv, folder: string, context: Context): Promise<readonly string[]> {
	const entries = await env.listDir(appendedPath(folder, "images")!, context);
	if (!entries.ok) return [];
	return entries.value
		.filter((entry) => entry.kind === "file" && IMAGE_NAME.test(entry.name))
		.map((entry) => `images/${entry.name}`)
		.sort();
}

/** `file`'s bytes on `env`, only where it really is inside `folder` (anywhere without one) and at most `max` long. */
async function readInside(
	env: ExecutionEnv,
	folder: string | undefined,
	file: string,
	max: number,
	context: Context,
): Promise<
	| { readonly kind: "read"; readonly bytes: Uint8Array }
	| { readonly kind: "notFound" | "outside" | "tooLarge" | "unreadable" }
> {
	const real = await env.canonicalPath(file, context);
	if (!real.ok) return failed(real.error, context);
	if (folder !== undefined) {
		const inside = await env.canonicalPath(folder, context);
		if (!inside.ok) return failed(inside.error, context);
		if (pathBelow(inside.value, real.value) === undefined) return { kind: "outside" };
	}
	const opened = await env.openBinaryReader(real.value, { noFollow: true }, context);
	if (!opened.ok) return failed(opened.error, context);
	const reader = opened.value;
	try {
		const info = await reader.info(context);
		if (!info.ok) return failed(info.error, context);
		if (info.value.size > max) return { kind: "tooLarge" };
		const parts: Uint8Array[] = [];
		for (let at = 0; at < info.value.size; ) {
			const part = await reader.read(at, Math.min(info.value.size - at, 1024 * 1024), context);
			if (!part.ok) return failed(part.error, context);
			if (part.value.length === 0) break;
			parts.push(part.value);
			at += part.value.length;
		}
		return { kind: "read", bytes: Buffer.concat(parts) };
	} finally {
		await reader.close(context);
	}
}

/** Why a file can't be read; a call given up throws instead, so it never reads as a missing file. */
function failed(error: FileError, context: Context): { readonly kind: "notFound" | "unreadable" } {
	context.abortSignal?.throwIfAborted();
	return { kind: error.code === "not_found" || error.code === "not_directory" ? "notFound" : "unreadable" };
}

/** `meta.json`'s facts and the pictures it says are missing. */
type Meta = { readonly facts: PostFacts; readonly declared: readonly string[]; readonly bad: boolean };

const NO_FACTS: PostFacts = {
	title: "",
	sourceUrl: "",
	alternateUrls: [],
	docUrl: "",
	author: "",
	publishedAt: "",
	translatedAt: "",
	tags: [],
	topic: "",
	summary: "",
	language: "",
};
const NO_META: Meta = { facts: NO_FACTS, declared: [], bad: false };

/** The fields this file reads of `meta.json`, whatever they hold. */
type MetaFields = Readonly<
	Partial<
		Record<
			| "title"
			| "source_url"
			| "source_url_alternate"
			| "claude_doc_url"
			| "author"
			| "published_at"
			| "translated_at"
			| "tags"
			| "topic"
			| "summary"
			| "language"
			| "missing_images"
			| "missingImages"
			| "path"
			| "file"
			| "src"
			| "url",
			unknown
		>
	>
>;

async function metaOf(env: ExecutionEnv, folder: string, context: Context): Promise<Meta> {
	const read = await readInside(env, folder, appendedPath(folder, "meta.json")!, META_BYTES_MAX, context);
	if (read.kind === "notFound") return NO_META;
	if (read.kind !== "read") return { ...NO_META, bad: true };
	let value: unknown;
	try {
		value = JSON.parse(decoded(read.bytes));
	} catch {
		return { ...NO_META, bad: true };
	}
	if (typeof value !== "object" || value === null || Array.isArray(value)) return { ...NO_META, bad: true };
	const fields = value as MetaFields;
	const text = (name: keyof MetaFields, max: number) => {
		const field = fields[name];
		return typeof field === "string" ? field.trim().slice(0, max) : "";
	};
	return {
		facts: {
			title: text("title", 1000),
			sourceUrl: text("source_url", 4000),
			alternateUrls: addressesIn(fields.source_url_alternate),
			docUrl: text("claude_doc_url", 4000),
			author: text("author", 1000),
			publishedAt: text("published_at", 100),
			translatedAt: dayIn(text("translated_at", 100)),
			tags: tagsOf(Array.isArray(fields.tags) ? fields.tags.filter((tag) => typeof tag === "string") : []),
			topic: oneLine(text("topic", 60)),
			summary: oneLine(text("summary", 500)),
			// Another program's word for it that is no tag says nothing.
			language: languageTag(text("language", 100)) ?? "",
		},
		declared: namesIn(fields.missing_images ?? fields.missingImages),
		bad: false,
	};
}

/** The web addresses `value`, one text or a list of them, names. */
function addressesIn(value: unknown): readonly string[] {
	const urls = Array.isArray(value) ? value : [value];
	return urls.filter((url) => typeof url === "string" && webAddress(url) !== undefined).slice(0, 20);
}

/** The pictures a `missing_images` list names: texts, or objects saying their path or address. */
function namesIn(value: unknown): readonly string[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((item: unknown) => {
		if (typeof item === "string") return item.trim() === "" ? [] : [shown(item.trim())];
		if (typeof item !== "object" || item === null) return [];
		const fields = item as MetaFields;
		const name = [fields.path, fields.file, fields.src, fields.url].find((one) => typeof one === "string");
		return typeof name === "string" && name !== "" ? [shown(name)] : [];
	});
}

/** `tags` as kept: trimmed, lower case, each once, none empty. */
export function tagsOf(tags: readonly string[]): string[] {
	return [
		...new Set(tags.map((tag) => tag.trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ").slice(0, 60))),
	].filter((tag) => tag !== "");
}

function decoded(bytes: Uint8Array): string {
	return new TextDecoder().decode(bytes).replace(/\r\n?/g, "\n");
}

/** The type of the picture in `bytes`, by its first bytes, never its name; `undefined` for anything else. */
export function imageType(bytes: Uint8Array): string | undefined {
	const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
	if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
	if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
	if (/^GIF8[79]a/.test(head)) return "image/gif";
	if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "image/webp";
	if (/^ftypavi[fs]/.test(head.slice(4))) return "image/avif";
	if (head.startsWith("BM") && bytes.length > 26) return "image/bmp";
	// Drawn only in an `img`, where an SVG runs no script and loads nothing.
	if (
		/^(?:\xef\xbb\xbf)?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)
	)
		return "image/svg+xml";
	return undefined;
}

/** Whether the library's `kept` is `post`, read with fingerprint `hash`: a topic, summary or day `post` lacks says nothing. */
export function isSame(
	kept: { readonly hash: string; readonly topic: string; readonly summary: string; readonly translatedAt: string },
	post: Pick<ReadPost, "topic" | "summary" | "translatedAt">,
	hash: string,
): boolean {
	return (
		kept.hash === hash &&
		(post.topic === "" || topicKey(post.topic) === topicKey(kept.topic)) &&
		(post.summary === "" || post.summary === kept.summary) &&
		(post.translatedAt === "" || post.translatedAt === kept.translatedAt)
	);
}

/** What tells one state of a post from another: its text, its pictures, its facts but those no hash holds. */
export function fingerprint(
	post: Omit<ReadPost, "badMeta" | "tags" | "topic" | "summary" | "language" | "translatedAt">,
): string {
	const hash = createHash("sha256");
	hash.update(
		JSON.stringify([
			post.title,
			post.sourceUrl,
			post.alternateUrls,
			post.docUrl,
			post.author,
			post.publishedAt,
			post.markdown,
			post.missing.map(({ path, why }) => [path, why]),
		]),
	);
	for (const image of [...post.images].sort((a, b) => (a.path < b.path ? -1 : 1)))
		hash.update(`\n${image.path}\n${image.base64}`);
	return hash.digest("hex");
}

function denied(path: string, error: FileError) {
	return invalid("args", `blogs: ${path}: ${error.message}`, { message: messages.message("pathDenied", path) });
}

/** `result`'s value, or its failure in words. */
export function done<T>(result: Result<T, FileError>, path: string): T {
	if (result.ok) return result.value;
	throw denied(path, result.error);
}
