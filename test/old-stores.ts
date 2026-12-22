// The stores older versions wrote, as small readable files (`stores/<version>.json`): the plugin's own tables, each with
// its definition, its SQL and its rows, made by running that version (`stores/make.ts`) on invented posts. An upgrade
// test puts one into a stopped server's store in place of the plugin's tables, and starts the server again.
//
// What a store says of the rest of its Pi (the library, the people, their chats) stands in the files as `{library}` and
// the like, and is filled in with what the test's server has.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PNG, postIn } from "./fixtures.ts";

/** The versions with a store kept here, in their order. */
export const VERSIONS = ["0.1.0", "0.2.0", "0.2.1", "0.3.1", "0.4.0", "0.5.0", "0.6.0"] as const;

export type Version = (typeof VERSIONS)[number];

type Value = string | number | null;

/** One table: Chord's definition of it, the statements that make it, its columns and its rows. */
type Table = {
	readonly definition: string;
	readonly sql: readonly string[];
	readonly columns: readonly string[];
	readonly rows: readonly (readonly Value[])[];
};

/** The plugin's tables, by name. */
export type Tables = Readonly<Record<string, Table>>;

/** What a store's rows name of its Pi: their ids, and the folder the import read. */
export type Names = {
	readonly library: string;
	readonly owner: string;
	readonly ann: string;
	readonly folder: string;
	readonly ownerChat: string;
	readonly annChat: string;
	readonly ownerPlace: string;
	readonly annPlace: string;
};

const PREFIX = "hoan.blogs.store:";
const storeOf = (dataDir: string) => new DatabaseSync(join(dataDir, "server/store.sqlite"));
const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** The plugin's tables in the stopped server's data directory `dataDir`. */
export function tablesIn(dataDir: string): Tables {
	const db = storeOf(dataDir);
	try {
		const tables: Record<string, Table> = {};
		const kept = db.prepare("SELECT name, definition FROM chord_tables WHERE name LIKE ? ORDER BY name");
		for (const { name, definition } of kept.all(`${PREFIX}%`) as { name: string; definition: string }[]) {
			const sql = db
				.prepare("SELECT sql FROM sqlite_master WHERE tbl_name = ? AND sql IS NOT NULL ORDER BY type DESC, name")
				.all(name)
				.map((row) => String(row.sql));
			const columns = db.prepare(`PRAGMA table_info(${quoted(name)})`).all();
			const rows = db.prepare(`SELECT * FROM ${quoted(name)}`).all();
			tables[name] = {
				definition,
				sql,
				columns: columns.map((column) => String(column.name)),
				rows: rows.map((row) => Object.values(row) as Value[]),
			};
		}
		return tables;
	} finally {
		db.close();
	}
}

/** Puts `tables` into the stopped server's data directory `dataDir`, in place of all the plugin has there. */
export function putTables(dataDir: string, tables: Tables): void {
	const db = storeOf(dataDir);
	try {
		db.exec("BEGIN");
		for (const name of Object.keys(tablesIn(dataDir))) db.exec(`DROP TABLE ${quoted(name)}`);
		db.prepare("DELETE FROM chord_tables WHERE name LIKE ?").run(`${PREFIX}%`);
		for (const [name, { definition, sql, columns, rows }] of Object.entries(tables)) {
			for (const statement of sql) db.exec(statement);
			db.prepare("INSERT INTO chord_tables (name, definition) VALUES (?, ?)").run(name, definition);
			const insert = db.prepare(`INSERT INTO ${quoted(name)} VALUES (${columns.map(() => "?").join(", ")})`);
			for (const row of rows) insert.run(...row);
		}
		db.exec("COMMIT");
	} finally {
		db.close();
	}
}

/** `tables` with each text cell through `change`. */
function eachText(tables: Tables, change: (text: string) => string): Tables {
	return Object.fromEntries(
		Object.entries(tables).map(([name, table]) => [
			name,
			{
				...table,
				rows: table.rows.map((row) => row.map((cell) => (typeof cell === "string" ? change(cell) : cell))),
			},
		]),
	);
}

/** The store `version` wrote, naming what `names` are. */
export async function storeOfVersion(version: Version, names: Names): Promise<Tables> {
	const file = new URL(`stores/${version}.json`, import.meta.url);
	const { tables }: { readonly tables: Tables } = JSON.parse(await readFile(file, "utf8"));
	return eachText(tables, (text) =>
		text.replace(/\{(\w+)\}/g, (whole, name) => (names as Readonly<Record<string, string>>)[name] ?? whole),
	);
}

const TIMES = ["savedAt", "updatedAt", "at"];
/** The first moment in a kept store; each later one stands a minute after the one before. */
const FIRST_TIME = Date.UTC(2026, 0, 5, 12);

/**
 * `tables` as they are kept: what `names` are as placeholders, other ids and times numbered in their order, rows sorted.
 * So one version run twice writes one file.
 */
export function settled(tables: Tables, names: Names): Tables {
	const known = Object.entries(names).filter(([, value]) => value !== "");
	const placed = eachText(tables, (text) =>
		known.reduce((now, [name, value]) => now.replaceAll(value, `{${name}}`), text),
	);
	const cells = Object.values(placed).flatMap(({ rows }) => rows.flat());
	const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/g;
	const ids = [...new Set(cells.flatMap((cell) => (typeof cell === "string" ? (cell.match(UUID) ?? []) : [])))].sort();
	const numbered = eachText(placed, (text) =>
		text.replace(UUID, (id) => `01900000-0000-7000-8000-${String(ids.indexOf(id) + 1).padStart(12, "0")}`),
	);
	const times = new Set<number>();
	const eachTime = (change: (time: number) => number) =>
		Object.fromEntries(
			Object.entries(numbered).map(([name, table]) => [
				name,
				{
					...table,
					rows: table.rows.map((row) =>
						row.map((cell, at) =>
							typeof cell === "number" && TIMES.includes(table.columns[at]!) ? change(cell) : cell,
						),
					),
				},
			]),
		);
	eachTime((time) => {
		times.add(time);
		return time;
	});
	const order = [...times].sort((a, b) => a - b);
	const timed = eachTime((time) => FIRST_TIME + order.indexOf(time) * 60_000);
	return Object.fromEntries(
		Object.entries(timed).map(([name, table]) => [
			name,
			{
				...table,
				rows: table.rows
					.map((row) => JSON.stringify(row))
					.sort()
					.map((row) => JSON.parse(row)),
			},
		]),
	);
}

/** The text of the post every kept store has, and the facts its file says. */
export const OLD_TEXT = "# Bài cũ\n\n![a](images/a.png)\n![b](images/b.png)\n\nBộ nhớ, một が hai.";
const OLD_META = {
	source_url: "https://x.com/example/status/1",
	source_url_alternate: "https://blog.example/a",
	author: "Ann Lee",
	published_at: "2020-01-02",
	topic: "Đời sống",
	summary: "Một câu.",
	tags: ["cũ"],
};

/** Writes the folder that post was imported from into `folder`. */
export const oldPostIn = (folder: string) => postIn(folder, "a", OLD_TEXT, OLD_META, { "images/a.png": PNG });
