// Posts on disk as the import reads them, for the tests: folders made fresh per case.
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A 1×1 PNG. */
export const PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
	"base64",
);

export const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>alert(1)</script></svg>';

/** An empty folder of the case's own, as the machine spells it. */
export async function emptyFolder(): Promise<string> {
	return realpath(await mkdtemp(join(tmpdir(), "hoan-blogs-")));
}

/** Writes post folder `name` in `root`: its text, its `meta.json` (none left out), its files by path. */
export async function postIn(
	root: string,
	name: string,
	markdown: string,
	meta?: object | string,
	files: Readonly<Record<string, string | Buffer>> = {},
): Promise<string> {
	const folder = join(root, name);
	await mkdir(join(folder, "images"), { recursive: true });
	await writeFile(join(folder, "index.md"), markdown);
	if (meta !== undefined)
		await writeFile(join(folder, "meta.json"), typeof meta === "string" ? meta : JSON.stringify(meta));
	for (const [path, content] of Object.entries(files)) await writeFile(join(folder, path), content);
	return folder;
}
