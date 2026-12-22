// A post's topic changed from a menu: the topics there, none, or a new one named in a sheet. The menu stands on a row of
// the list and in the reader; whoever shows it holds Write.
import { Button, Field, Input } from "@earendil-works/elanor-react";
import {
	type Access,
	AddIcon,
	CheckIcon,
	ErrorLine,
	Menu,
	SheetFrame,
	useAction,
	useMessages,
	usePopup,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactElement, type ReactNode, useState } from "react";
import type { LibraryKind, PostRow, TopicRow } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { topicOf } from "./shelves.ts";

type Write = Access<typeof LibraryKind.contract, "write">;

/** Drawn as `trigger` holding `children`; `more`: the menu's items after the topics. */
export function TopicMenu({
	row,
	topics,
	write,
	trigger,
	children,
	more,
}: {
	readonly row: PostRow;
	readonly topics: readonly TopicRow[];
	readonly write: Write;
	readonly trigger: ReactElement;
	readonly children?: ReactNode;
	readonly more?: ReactNode;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const sheet = useSheet();
	const action = useAction(write);
	const now = topicOf(row, topics);
	const move = (topic: string) =>
		action.run((ctx) => write.changeFacts({ changes: [{ post: row.post, topic }] }, ctx));
	return (
		<>
			<Menu.Root popup={popup}>
				<Menu.Trigger render={trigger}>{children}</Menu.Trigger>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup className={styles.longMenu} data-blogs-topic-menu="">
							<Menu.Group>
								<Menu.GroupLabel>{t("topicFor")}</Menu.GroupLabel>
								{topics.map(({ topic, name }) => (
									<Menu.Item
										aria-current={topic === now?.topic ? "true" : undefined}
										endAdornment={topic === now?.topic ? <CheckIcon /> : undefined}
										key={topic}
										onClick={() => void move(name)}
									>
										{name}
									</Menu.Item>
								))}
								<Menu.Item
									aria-current={now === undefined ? "true" : undefined}
									endAdornment={now === undefined ? <CheckIcon /> : undefined}
									onClick={() => void move("")}
								>
									{t("unsorted")}
								</Menu.Item>
								<Menu.Item icon={<AddIcon />} onClick={() => sheet.open("new")}>
									{t("newTopic")}
								</Menu.Item>
							</Menu.Group>
							{more === undefined ? null : (
								<>
									<Menu.Separator />
									{more}
								</>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			<ErrorLine text={action.error} />
			{sheet.isOpen("new") ? (
				<SheetFrame onClose={() => sheet.close()} title={t("newTopicTitle")}>
					<NewTopic
						autoFocus
						error={action.error}
						onName={async (name) => {
							if ((await move(name)).kind === "done") sheet.close();
						}}
						pending={action.pending}
					/>
				</SheetFrame>
			) : null}
		</>
	);
}

function NewTopic({
	autoFocus = false,
	label = "topicName",
	onName,
	pending,
	error,
}: {
	readonly autoFocus?: boolean;
	readonly label?: "topicName" | "newTopicTitle";
	readonly onName: (name: string) => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}) {
	const { t } = useMessages(messages);
	const [name, setName] = useState("");
	return (
		<form
			className={styles.sheet}
			onSubmit={(event) => {
				event.preventDefault();
				if (name.trim() !== "") void onName(name);
			}}
		>
			<Field.Root>
				<Field.Label>{t(label)}</Field.Label>
				<Input
					autoFocus={autoFocus}
					maxLength={60}
					onChange={(event) => setName(event.currentTarget.value)}
					placeholder={t("topicNameHint")}
					value={name}
				/>
			</Field.Root>
			<ErrorLine text={error} />
			<div className={styles.sheetActions}>
				<Button disabled={name.trim() === ""} pending={pending} type="submit">
					{t("moveHere")}
				</Button>
			</div>
		</form>
	);
}

/** A post put under one of the topics there, none, or a new one typed: the reader's sheet. */
export function TopicForm({
	row,
	topics,
	write,
	onDone,
}: {
	readonly row: PostRow;
	readonly topics: readonly TopicRow[];
	readonly write: Write;
	readonly onDone: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(write);
	const now = topicOf(row, topics);
	const move = async (topic: string) => {
		const answer = await action.run((ctx) => write.changeFacts({ changes: [{ post: row.post, topic }] }, ctx));
		if (answer.kind === "done") onDone();
	};
	const choice = (name: string, words: string, current: boolean) => (
		<li key={words}>
			<button
				aria-current={current ? "true" : undefined}
				className={styles.topicChoice}
				onClick={() => void move(name)}
				type="button"
			>
				<span>{words}</span>
				{current ? <CheckIcon /> : null}
			</button>
		</li>
	);
	return (
		<div className={styles.sheet}>
			<ul className={styles.topics}>
				{topics.map(({ topic, name }) => choice(name, name, topic === now?.topic))}
				{choice("", t("unsorted"), now === undefined)}
			</ul>
			<NewTopic error={action.error} label="newTopicTitle" onName={move} pending={action.pending} />
		</div>
	);
}
