// What the library is set to, for who may edit: the language it translates into and its notes for the agents. And, for
// anyone, the language they read this plugin in, which is their own setting and changes nothing for others.
import { Button, Text, TextArea } from "@earendil-works/elanor-react";
import { type Access, ErrorLine, RowList, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useId, useState } from "react";
import { type LibraryKind, NOTES_MAX, ReadingLanguage, type Settings } from "./contract.ts";
import { LanguageChoice, ownLanguage } from "./language-choice.tsx";
import { languageName, TEXTS } from "./languages.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { type Choice, shownChoice } from "./texts-language.ts";

type Edit = Access<typeof LibraryKind.contract, "edit">;

export function SettingsSheet({
	settings,
	edit,
	onClose,
}: {
	readonly settings: Settings;
	readonly edit: Edit;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={onClose} title={t("settings")}>
			<SettingsForm edit={edit} onSaved={onClose} settings={settings} />
		</SheetFrame>
	);
}

function SettingsForm({
	settings,
	edit,
	onSaved,
}: {
	readonly settings: Settings;
	readonly edit: Edit;
	readonly onSaved: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(edit);
	const id = useId();
	const [language, setLanguage] = useState(settings.language || ownLanguage());
	const [notes, setNotes] = useState(settings.notes);
	const save = async () => {
		if ((await action.run((ctx) => edit.changeSettings({ language, notes }, ctx))).kind === "done") onSaved();
	};
	return (
		<form
			className={styles.sheet}
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<div className={styles.setting}>
				<Text className={styles.settingName}>{t("defaultLanguage")}</Text>
				<Text className={styles.muted}>{t("defaultLanguageHint")}</Text>
				<LanguageChoice label={t("defaultLanguage")} onChange={setLanguage} value={language} />
			</div>
			<div className={styles.setting}>
				<label className={styles.settingName} htmlFor={id}>
					{t("notes")}
				</label>
				<Text className={styles.muted}>{t("notesHint")}</Text>
				<TextArea
					id={id}
					maxLength={NOTES_MAX}
					onChange={(event) => setNotes(event.currentTarget.value)}
					rows={6}
					value={notes}
				/>
			</div>
			<ErrorLine text={action.error} />
			<div className={styles.sheetActions}>
				<Button disabled={language === ""} pending={action.pending} type="submit">
					{t("save")}
				</Button>
			</div>
		</form>
	);
}

/** The person's own choice of what this plugin's texts are in; in the library's menu, and among their preferences. */
export function TextsSheet({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={onClose} title={t("textsLanguage")}>
			<RowList>
				<TextsPicker description={t("textsLanguageHint")} label={t("textsLanguage")} />
			</RowList>
		</SheetFrame>
	);
}

/** The choice's row: each language in its own words, so it is found by who can read no other. */
export function TextsPicker(named: PreferenceControlProps) {
	const { t } = useMessages(messages);
	const [chosen, set] = usePreference(ReadingLanguage);
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": ReadingLanguage.name }}
			onPick={set}
			options={[
				{ value: "pi" as Choice, label: t("textsFollow") },
				...TEXTS.map((one) => ({ value: one as Choice, label: languageName(one, one) })),
			]}
			value={shownChoice(chosen)}
			{...named}
		/>
	);
}
