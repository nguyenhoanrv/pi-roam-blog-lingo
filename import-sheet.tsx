// The import: a folder typed, what it holds and what an import would do, then the import and what it did.
import { Button, Field, Heading, Input, Text } from "@earendil-works/elanor-react";
import {
	type Access,
	CheckRow,
	ErrorLine,
	RowList,
	SheetFrame,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { ImportPreview, ImportResult, LibraryKind, Settings, UnreadableWhy } from "./contract.ts";
import { ownLanguage } from "./language-choice.tsx";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { MissingList } from "./missing.tsx";
import { shownTitle } from "./own.ts";

type Edit = Access<typeof LibraryKind.contract, "edit">;

type Props = { readonly edit: Edit; readonly settings: Settings; readonly onClose: () => void };

export function ImportSheet({ edit, settings, onClose }: Props) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={onClose} title={t("importTitle")}>
			<ImportForm edit={edit} onClose={onClose} settings={settings} />
		</SheetFrame>
	);
}

function ImportForm({ edit, settings, onClose }: Props) {
	const { t } = useMessages(messages);
	// Of the posts that say none.
	const language = settings.language || ownLanguage();
	const checking = useAction(edit);
	const importing = useAction(edit);
	const [folder, setFolder] = useState(settings.folder);
	const [update, setUpdate] = useState(false);
	// What was previewed, and the folder as typed then: an import runs only on what the person saw.
	const [seen, setSeen] = useState<{ readonly typed: string; readonly preview: ImportPreview }>();
	const [result, setResult] = useState<ImportResult>();
	const preview = seen?.typed === folder ? seen.preview : undefined;
	const check = async () => {
		const typed = folder;
		const answer = await checking.run((ctx) => edit.previewImport({ folder: typed, language }, ctx));
		if (answer.kind === "done") setSeen({ typed, preview: answer.value });
	};
	const run = async () => {
		const answer = await importing.run((ctx) => edit.runImport({ folder, update, language }, ctx));
		if (answer.kind === "done") setResult(answer.value);
	};
	if (result !== undefined)
		return (
			<div className={styles.sheet} data-blogs-import-result="">
				<ResultSummary result={result} />
				<Button onClick={onClose}>{t("close")}</Button>
			</div>
		);
	const count = (status: ImportPreview["entries"][number]["status"]) =>
		preview?.entries.filter((entry) => entry.status === status).length ?? 0;
	const willImport = count("new") + (update ? count("changed") : 0);
	return (
		<div className={styles.sheet}>
			<Text className={styles.muted}>{t("importText")}</Text>
			<form
				className={styles.folderForm}
				onSubmit={(event) => {
					event.preventDefault();
					void check();
				}}
			>
				<Field.Root>
					<Field.Label>{t("folder")}</Field.Label>
					<Input
						autoCapitalize="off"
						autoCorrect="off"
						disabled={importing.pending}
						onChange={(event) => setFolder(event.currentTarget.value)}
						spellCheck={false}
						value={folder}
					/>
				</Field.Root>
				<Button
					disabled={folder.trim() === "" || importing.pending}
					hierarchy={preview === undefined ? "primary" : "secondary"}
					pending={checking.pending}
					type="submit"
				>
					{t("check")}
				</Button>
			</form>
			<ErrorLine text={checking.error} />
			{preview === undefined ? null : (
				<>
					<PreviewSummary preview={preview} />
					{count("changed") === 0 ? null : (
						<RowList>
							<CheckRow
								checked={update}
								description={t("updateHint")}
								disabled={importing.pending}
								label={t("updateToo")}
								onChange={setUpdate}
							/>
						</RowList>
					)}
					<ErrorLine text={importing.error} />
					<Button disabled={willImport === 0} onClick={() => void run()} pending={importing.pending}>
						{importing.pending
							? t("importing")
							: willImport === 0
								? t("nothingToImport")
								: t("runImport", willImport)}
					</Button>
				</>
			)}
		</div>
	);
}

/** What a folder holds: the counts, then every entry. */
function PreviewSummary({ preview: { folder, entries, unreadable } }: { readonly preview: ImportPreview }) {
	const { t } = useMessages(messages);
	const count = (status: (typeof entries)[number]["status"]) =>
		entries.filter((entry) => entry.status === status).length;
	const missing = entries.reduce((sum, entry) => sum + entry.missing.length, 0);
	if (entries.length === 0 && unreadable.length === 0) return <output>{t("nothingFound")}</output>;
	return (
		<div className={styles.summary} data-blogs-preview="">
			<output className={styles.summary}>
				<Heading level={3} size={6}>
					{t("found", entries.length)}
				</Heading>
				<Counts
					counts={[
						t("countNew", count("new")),
						t("countKnown", count("same")),
						count("changed") > 0 && t("countChanged", count("changed")),
						count("repeated") > 0 && t("countRepeated", count("repeated")),
						t("countMissing", missing),
						t("countUnreadable", unreadable.length),
					]}
				/>
				<div className={styles.path}>{folder}</div>
			</output>
			<ul className={styles.entries}>
				{entries.map((entry) => (
					<li key={entry.name}>
						<div className={styles.entryTitle}>{shownTitle(entry.title)}</div>
						<div className={styles.facts}>
							{entry.name} · {t(STATUS[entry.status])}
							{entry.missing.length === 0 ? null : ` · ${t("missingCount", entry.missing.length)}`}
						</div>
						{entry.badMeta ? <div className={styles.warning}>{t("badMeta")}</div> : null}
						{entry.missing.length === 0 ? null : <MissingList missing={entry.missing} />}
					</li>
				))}
			</ul>
			<UnreadableEntries unreadable={unreadable} />
		</div>
	);
}

const STATUS = {
	new: "statusNew",
	same: "statusSame",
	changed: "statusChanged",
	repeated: "statusRepeated",
} as const;

/** What an import did, everything it left out named. */
function ResultSummary({ result }: { readonly result: ImportResult }) {
	const { t } = useMessages(messages);
	const missing = result.missing.reduce((sum, post) => sum + post.missing.length, 0);
	return (
		<div className={styles.summary}>
			<output className={styles.summary}>
				<Heading level={3} size={6}>
					{t("importDone")}
				</Heading>
				<Counts
					counts={[
						t("countImported", result.imported),
						result.updated > 0 && t("countUpdated", result.updated),
						t("countSkipped", result.skipped),
						t("countMissing", missing),
						t("countUnreadable", result.unreadable.length),
					]}
				/>
			</output>
			{result.missing.length === 0 ? null : (
				<ul className={styles.entries}>
					{result.missing.map((post, at) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a fixed answer; two posts may share a title
						<li key={at}>
							<div className={styles.entryTitle}>{shownTitle(post.title)}</div>
							<MissingList missing={post.missing} />
						</li>
					))}
				</ul>
			)}
			<UnreadableEntries unreadable={result.unreadable} />
		</div>
	);
}

function Counts({ counts }: { readonly counts: readonly (string | false)[] }): ReactNode {
	return <Text>{counts.filter((count) => count !== false).join(" · ")}</Text>;
}

function UnreadableEntries({ unreadable }: { readonly unreadable: ImportPreview["unreadable"] }) {
	const { t } = useMessages(messages);
	if (unreadable.length === 0) return null;
	return (
		<div>
			<Heading level={4} size={6}>
				{t("unreadableTitle")}
			</Heading>
			<ul className={styles.missing}>
				{unreadable.map(({ name, why }) => (
					<li key={name}>
						<code>{name}</code> ({t(ENTRY_WHY[why])})
					</li>
				))}
			</ul>
		</div>
	);
}

const ENTRY_WHY = {
	denied: "entryDenied",
	noMarkdown: "entryNoMarkdown",
	severalMarkdown: "entrySeveralMarkdown",
	link: "entryLink",
	outside: "entryOutside",
	tooLarge: "entryTooLarge",
	empty: "entryEmpty",
} as const satisfies Record<UnreadableWhy, string>;
