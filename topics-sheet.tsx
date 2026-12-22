// The topics arranged: their order, their names, two made one, one removed, one added. For who may edit; a post's own
// topic is changed where the post is (`topic-menu.tsx`).
import { Button, IconButton, Input, Text } from "@earendil-works/elanor-react";
import {
	type Access,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	ErrorLine,
	Menu,
	MoreHorizIcon,
	SheetFrame,
	useAction,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Choice } from "./choice.tsx";
import type { LibraryKind, PostRow, TopicId, TopicRow } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";

type Props = {
	readonly topics: readonly TopicRow[];
	readonly posts: readonly PostRow[];
	readonly write: Access<typeof LibraryKind.contract, "write">;
	readonly edit: Access<typeof LibraryKind.contract, "edit">;
	readonly onClose: () => void;
};

export function TopicsSheet(props: Props) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={props.onClose} title={t("topicsTitle")}>
			<Arrange {...props} />
		</SheetFrame>
	);
}

/** What is being done to a topic, in its row's place. */
type Doing = { readonly topic: TopicId; readonly what: "rename" | "merge" | "remove" };

function Arrange({ topics, posts, write, edit }: Props) {
	const { t } = useMessages(messages);
	const adding = useAction(write);
	const action = useAction(edit);
	const [doing, setDoing] = useState<Doing>();
	const [name, setName] = useState("");
	const list = useRef<HTMLUListElement>(null);
	// A moved row's button keeps the keyboard: the row stands elsewhere now, and at an end that way is shut.
	const moved = useRef<{ readonly topic: TopicId; readonly way: "up" | "down" }>(undefined);
	const order = topics.map(({ topic }) => topic).join(" ");
	// biome-ignore lint/correctness/useExhaustiveDependencies: run when the order changed
	useLayoutEffect(() => {
		if (moved.current === undefined) return;
		const { topic, way } = moved.current;
		moved.current = undefined;
		const row = list.current?.querySelector(`[data-blogs-topic="${topic}"]`);
		const button = (one: string) => row?.querySelector<HTMLElement>(`[data-way="${one}"]:not(:disabled)`);
		(button(way) ?? button(way === "up" ? "down" : "up"))?.focus();
	}, [order]);
	const run = async (change: Parameters<typeof action.run>[0]) => {
		if ((await action.run(change)).kind === "done") setDoing(undefined);
	};
	const move = (at: number, way: "up" | "down") => {
		const { topic } = topics[at]!;
		moved.current = { topic, way };
		// Placed as the person sees them all, so nothing but this one moves.
		const placed = topics.map((one) => one.topic).filter((one) => one !== topic);
		placed.splice(way === "up" ? at - 1 : at + 1, 0, topic);
		void run((ctx) => edit.orderTopics({ topics: placed }, ctx));
	};
	return (
		<div className={styles.sheet}>
			{topics.length === 0 ? <Text className={styles.muted}>{t("noTopics")}</Text> : null}
			<ul className={styles.topics} ref={list}>
				{topics.map(({ topic, name: called }, at) => {
					const count = posts.filter((row) => row.topic === topic).length;
					const cancel = () => setDoing(undefined);
					const own = doing?.topic === topic ? doing.what : undefined;
					return (
						<li data-blogs-topic={topic} key={topic}>
							{own === "rename" ? (
								<Rename
									name={called}
									onCancel={cancel}
									onName={(next) => void run((ctx) => edit.renameTopic({ topic, name: next }, ctx))}
									pending={action.pending}
								/>
							) : own === "merge" ? (
								<Merge
									name={called}
									onCancel={cancel}
									onInto={(into) => void run((ctx) => edit.mergeTopic({ topic, into }, ctx))}
									others={topics.filter((other) => other.topic !== topic)}
									pending={action.pending}
								/>
							) : own === "remove" ? (
								<Doable
									act={t("removeAct")}
									destroys
									onAct={() => void run((ctx) => edit.removeTopic({ topic }, ctx))}
									onCancel={cancel}
									pending={action.pending}
								>
									<Text>{t("removeTopicAsk", called, count)}</Text>
								</Doable>
							) : (
								<div className={styles.topicRow}>
									<span className={styles.topicName}>{called}</span>
									<span className={styles.muted}>{t("postCount", count)}</span>
									<IconButton
										aria-label={t("moveUp", called)}
										data-way="up"
										disabled={at === 0}
										onClick={() => move(at, "up")}
									>
										<ArrowUpwardIcon />
									</IconButton>
									<IconButton
										aria-label={t("moveDown", called)}
										data-way="down"
										disabled={at === topics.length - 1}
										onClick={() => move(at, "down")}
									>
										<ArrowDownwardIcon />
									</IconButton>
									<More
										alone={topics.length === 1}
										name={called}
										onPick={(what) => setDoing({ topic, what })}
									/>
								</div>
							)}
						</li>
					);
				})}
			</ul>
			{topics.some(({ placed }) => placed) ? (
				<div>
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => void run((ctx) => edit.orderTopics({ topics: [] }, ctx))}
					>
						{t("orderBySize")}
					</Button>
				</div>
			) : null}
			<ErrorLine text={action.error} />
			<form
				className={styles.inline}
				onSubmit={async (event) => {
					event.preventDefault();
					if (name.trim() === "") return;
					if ((await adding.run((ctx) => write.addTopic({ name }, ctx))).kind === "done") setName("");
				}}
			>
				<Input
					aria-label={t("topicName")}
					maxLength={60}
					onChange={(event) => setName(event.currentTarget.value)}
					placeholder={t("topicNameHint")}
					value={name}
				/>
				<Button disabled={name.trim() === ""} hierarchy="secondary" pending={adding.pending} type="submit">
					{t("addTopic")}
				</Button>
			</form>
			<ErrorLine text={adding.error} />
		</div>
	);
}

function More({
	name,
	alone,
	onPick,
}: {
	readonly name: string;
	/** There is no other topic to merge it into. */
	readonly alone: boolean;
	readonly onPick: (what: Doing["what"]) => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger render={<IconButton aria-label={t("moreFor", name)} />}>
				<MoreHorizIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup>
						<Menu.Item onClick={() => onPick("rename")}>{t("rename")}</Menu.Item>
						{alone ? null : <Menu.Item onClick={() => onPick("merge")}>{t("mergeInto")}</Menu.Item>}
						<Menu.Item onClick={() => onPick("remove")}>{t("removeTopic")}</Menu.Item>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

function Rename({
	name,
	onName,
	onCancel,
	pending,
}: {
	readonly name: string;
	readonly onName: (name: string) => void;
	readonly onCancel: () => void;
	readonly pending: boolean;
}) {
	const { t } = useMessages(messages);
	const [typed, setTyped] = useState(name);
	return (
		<Doable
			act={t("save")}
			disabled={typed.trim() === ""}
			onAct={() => onName(typed)}
			onCancel={onCancel}
			pending={pending}
		>
			<Input
				aria-label={t("topicName")}
				autoFocus
				maxLength={60}
				onChange={(event) => setTyped(event.currentTarget.value)}
				value={typed}
			/>
		</Doable>
	);
}

function Merge({
	name,
	others,
	onInto,
	onCancel,
	pending,
}: {
	readonly name: string;
	readonly others: readonly TopicRow[];
	readonly onInto: (topic: TopicId) => void;
	readonly onCancel: () => void;
	readonly pending: boolean;
}) {
	const { t } = useMessages(messages);
	const [into, setInto] = useState(others[0]!.topic);
	return (
		<Doable act={t("merge")} onAct={() => onInto(into)} onCancel={onCancel} pending={pending}>
			<span>{t("mergeWith", name)}</span>
			<Choice
				label={t("mergeInto")}
				onChange={(value) => setInto(value as TopicId)} // one of `others`
				options={others.map(({ topic, name }) => ({ value: topic, label: name }))}
				value={into}
			/>
		</Doable>
	);
}

/** A question in a row's place: what to fill in, then do it or not. */
function Doable({
	act,
	destroys = false,
	disabled = false,
	pending,
	onAct,
	onCancel,
	children,
}: {
	readonly act: string;
	readonly destroys?: boolean;
	readonly disabled?: boolean;
	readonly pending: boolean;
	readonly onAct: () => void;
	readonly onCancel: () => void;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	return (
		<form
			className={styles.inline}
			onSubmit={(event) => {
				event.preventDefault();
				if (!disabled) onAct();
			}}
		>
			{children}
			<Button disabled={disabled} pending={pending} semantic={destroys ? "negative" : undefined} type="submit">
				{act}
			</Button>
			<Button hierarchy="tertiary" onClick={onCancel} type="button">
				{t("cancel")}
			</Button>
		</form>
	);
}
