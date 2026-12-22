// The plugin as a test server loads it: its sources copied beside nothing else. The repository itself can't be given:
// its `node_modules` holds Pi Roam with its built-in plugins, and a plugin may not lie inside another's folder.
import { cp, mkdtemp, readdir, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** A new folder with the plugin's sources and manifest; the test removes it. */
export async function pluginCopy(): Promise<string> {
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "hoan-blogs-plugin-"))), "blog-library");
	for (const entry of await readdir(ROOT, { withFileTypes: true }))
		if (
			entry.isFile() &&
			(/\.(tsx?|css)$/.test(entry.name) || entry.name === "plugin.json" || entry.name === "README.md")
		)
			await cp(join(ROOT, entry.name), join(copy, entry.name));
	await writeFile(join(copy, "package.json"), JSON.stringify({ name: "hoan-blogs", type: "module" }));
	return copy;
}
