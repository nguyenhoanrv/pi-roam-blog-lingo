// The export: every post written as a Markdown folder into a folder typed, then what was written and left alone.
import { Button, Field, Input, Text } from "@earendil-works/elanor-react";
import { type Access, ErrorLine, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { ExportResult, LibraryKind } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";

type Props = { readonly edit: Access<typeof LibraryKind.contract, "edit">; readonly onClose: () => void };

export function ExportSheet(props: Props) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={props.onClose} title={t("exportTitle")}>
			<ExportForm {...props} />
		</SheetFrame>
	);
}

function ExportForm({ edit, onClose }: Props) {
	const { t } = useMessages(messages);
	const action = useAction(edit);
	const [folder, setFolder] = useState("~/Documents/blogs-export");
	const [result, setResult] = useState<ExportResult>();
	const run = async () => {
		const answer = await action.run((ctx) => edit.exportPosts({ folder }, ctx));
		if (answer.kind === "done") setResult(answer.value);
	};
	if (result !== undefined)
		return (
			<div className={styles.sheet}>
				<output className={styles.summary}>
					<Text>{t("exportDone", result.written.length, result.folder)}</Text>
					{result.skipped.length === 0 ? null : <Text>{t("exportSkipped", result.skipped.length)}</Text>}
				</output>
				{result.skipped.length === 0 ? null : (
					<ul className={styles.missing}>
						{result.skipped.map((name) => (
							<li key={name}>
								<code>{name}</code>
							</li>
						))}
					</ul>
				)}
				<Button onClick={onClose}>{t("close")}</Button>
			</div>
		);
	return (
		<form
			className={styles.sheet}
			onSubmit={(event) => {
				event.preventDefault();
				void run();
			}}
		>
			<Text className={styles.muted}>{t("exportText")}</Text>
			<Field.Root>
				<Field.Label>{t("exportFolder")}</Field.Label>
				<Input
					autoCapitalize="off"
					autoCorrect="off"
					onChange={(event) => setFolder(event.currentTarget.value)}
					spellCheck={false}
					value={folder}
				/>
			</Field.Root>
			<ErrorLine text={action.error} />
			<Button disabled={folder.trim() === ""} pending={action.pending} type="submit">
				{t("runExport")}
			</Button>
		</form>
	);
}
