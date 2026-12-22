// A new translation: a link pasted. The library is asked first whether it has the post; else a session is made as the
// person, where the library is open, with their request in it (`translating.ts`), on the model they pick: at first the one
// they chose last, else the one a new session gets there.
// The same request can be copied for any agent, so a person who may start no session, or has no model, isn't stuck.
import { Button, Field, Input, Text } from "@earendil-works/elanor-react";
import { reportError, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { type Access, ErrorLine, SheetFrame, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { firstOffered, ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import { Choice } from "./choice.tsx";
import { type LibraryKind, type PostId, type Settings, type TopicRow, TranslationModel } from "./contract.ts";
import { LanguageChoice, ownLanguage } from "./language-choice.tsx";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { modelToStart } from "./models.ts";
import { webAddress } from "./own.ts";
import { translationRequest } from "./request.ts";
import { useTexts } from "./texts-language.ts";

type Props = {
	readonly workspace: WorkspaceId;
	readonly read: Access<typeof LibraryKind.contract, "read">;
	readonly write: Access<typeof LibraryKind.contract, "write">;
	readonly topics: readonly TopicRow[];
	readonly settings: Settings;
	readonly onOpenPost: (post: PostId) => void;
	readonly onClose: () => void;
};

export function TranslateSheet(props: Props) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={props.onClose} title={t("translateTitle")}>
			<TranslateForm {...props} />
		</SheetFrame>
	);
}

function TranslateForm({ workspace, topics, settings, read, write, onOpenPost, onClose }: Props) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(write);
	const nearest = useNearestDefaults(workspace);
	const offered = useSessionModels(workspace, "new");
	const [link, setLink] = useState("");
	const [problem, setProblem] = useState<string>();
	const [kept, setKept] = useState<{ readonly link: string; readonly language: string; readonly post: PostId }>();
	const [unsent, setUnsent] = useState<WorkspaceId>();
	const [copied, setCopied] = useState<"copied" | "failed">();
	/** The topic the person chose by name; `""`: the agent's choice. */
	const [topic, setTopic] = useState("");
	const texts = useTexts();
	/** What to translate into, a tag; `""` while one is being typed. */
	const [language, setLanguage] = useState(settings.language || ownLanguage());
	const address = webAddress(link);
	const type = (next: string) => {
		setLink(next);
		setProblem(undefined);
		setCopied(undefined);
	};
	const [last, keepLast] = usePreference(TranslationModel);
	const [picked, setPicked] = useState<ModelChoice>();
	const models = offered.kind === "ready" ? offered.rows : undefined;
	const usual = nearest.kind === "ready" ? (nearest.defaults?.model ?? firstOffered(models)) : null;
	const before = modelToStart(last, models ?? [], usual);
	// The models or the defaults not readable: the server takes the place's own, and a session with no model says so itself.
	const model = models === undefined ? null : (picked ?? before.model);
	const waiting = nearest.kind === "loading" || offered.kind === "loading";
	const start = async () => {
		if (address === undefined) return setProblem(t("badAddress"));
		const url = address.href;
		const answer = await action.run(async (ctx) => {
			const { post } = await read.findByUrl({ url, language }, ctx);
			if (post !== null) return { kind: "kept" as const, post };
			if (model === null && models !== undefined && nearest.kind === "ready") return { kind: "noModel" as const };
			// Remembered beside the start, never in its way.
			if (picked !== undefined)
				await keepLast(picked, ctx).catch((error: unknown) => reportError("blogs: the model chosen", error, ctx));
			const made = await write.startTranslation(
				{ url, language, texts, ...(model === null ? {} : { model }), ...(topic === "" ? {} : { topic }) },
				ctx,
			);
			return { kind: "made" as const, ...made };
		});
		if (answer.kind !== "done") return;
		if (answer.value.kind === "kept") return setKept({ link, language, post: answer.value.post });
		if (answer.value.kind === "noModel") return setProblem(t("noModel"));
		if (!answer.value.sent) return setUnsent(answer.value.session);
		links.open({ kind: "workspace", workspace: answer.value.session });
		onClose();
	};
	const copy = async () => {
		if (address === undefined) return setProblem(t("badAddress"));
		try {
			await navigator.clipboard.writeText(translationRequest({ url: address.href, language, topic }, texts));
			setCopied("copied");
		} catch {
			// No clipboard here (a plain http page, a refused permission): the text is shown to copy by hand.
			setCopied("failed");
		}
	};
	const known = kept?.link === link && kept.language === language ? kept.post : undefined;
	return (
		<form
			className={styles.sheet}
			onSubmit={(event) => {
				event.preventDefault();
				void start();
			}}
		>
			<Text className={styles.muted}>{t("translateText")}</Text>
			<Field.Root>
				<Field.Label>{t("link")}</Field.Label>
				<Input
					autoCapitalize="off"
					autoCorrect="off"
					autoFocus
					inputMode="url"
					onChange={(event) => type(event.currentTarget.value)}
					placeholder="https://"
					spellCheck={false}
					value={link}
				/>
			</Field.Root>
			<div className={styles.setting}>
				<Text className={styles.settingName}>{t("language")}</Text>
				<LanguageChoice
					label={t("language")}
					onChange={(next) => {
						setLanguage(next);
						setCopied(undefined);
					}}
					value={language}
				/>
			</div>
			{topics.length === 0 ? null : (
				<div className={styles.setting}>
					<Text className={styles.settingName}>{t("topic")}</Text>
					<Choice
						label={t("topic")}
						onChange={(next) => {
							setTopic(next);
							setCopied(undefined);
						}}
						options={[
							{ value: "", label: t("topicByAgent") },
							...topics.map(({ name }) => ({ value: name, label: name })),
						]}
						value={topic}
					/>
				</div>
			)}
			{models === undefined ? null : (
				<div className={styles.setting}>
					<Text className={styles.settingName}>{t("model")}</Text>
					<ModelPicker
						models={models}
						onChange={(next) => {
							setPicked(next);
							setProblem(undefined);
						}}
						value={model}
					/>
					{before.gone && picked === undefined && model !== null ? (
						<Text className={styles.muted}>{t("modelGone")}</Text>
					) : null}
				</div>
			)}
			<ErrorLine text={problem ?? action.error} />
			{known === undefined ? null : (
				<output className={styles.problem}>
					<Text>{t("alreadyThere")}</Text>
					<Button
						density="compact"
						hierarchy="secondary"
						onClick={() => {
							onOpenPost(known);
							onClose();
						}}
					>
						{t("openPost")}
					</Button>
				</output>
			)}
			{unsent === undefined ? null : (
				<div className={styles.problem} role="alert">
					<Text>{t("notSent")}</Text>
					<Button
						density="compact"
						hierarchy="secondary"
						onClick={() => {
							links.open({ kind: "workspace", workspace: unsent });
							onClose();
						}}
					>
						{t("openSession")}
					</Button>
				</div>
			)}
			<div className={styles.sheetActions}>
				<Button disabled={language === ""} hierarchy="secondary" onClick={() => void copy()} type="button">
					{t(copied === "copied" ? "copied" : "copyRequest")}
				</Button>
				<Button
					disabled={link.trim() === "" || language === "" || waiting || unsent !== undefined}
					pending={action.pending}
					type="submit"
				>
					{t("start")}
				</Button>
			</div>
			{copied === "failed" && address !== undefined ? (
				<div>
					<Text>{t("copyFailed")}</Text>
					<pre className={styles.request}>{translationRequest({ url: address.href, language, topic }, texts)}</pre>
				</div>
			) : null}
		</form>
	);
}
