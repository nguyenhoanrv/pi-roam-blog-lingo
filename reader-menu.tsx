// What is done to a post now and then, behind ⋯ in the reader's bar: its topic, its tags, its document, its removal.
import { Chip, Input } from "@earendil-works/elanor-react";
import {
	type Access,
	ConfirmSheet,
	DeleteIcon,
	EditIcon,
	ErrorLine,
	LayersIcon,
	Menu,
	MoreHorizIcon,
	OpenInNewIcon,
	SheetFrame,
	useAction,
	useMessages,
	usePopup,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { BarButton } from "./bar-button.tsx";
import type { LibraryKind, PostRow, TopicRow } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { webAddress } from "./own.ts";
import { TopicForm } from "./topic-menu.tsx";

type Write = Access<typeof LibraryKind.contract, "write">;
type Edit = Access<typeof LibraryKind.contract, "edit">;

/** The menu; nothing where the reader may do none of it. */
export function ReaderMenu({
	row,
	topics,
	write,
	edit,
	onRemoved,
}: {
	readonly row: PostRow;
	readonly topics: readonly TopicRow[];
	readonly write: Write | undefined;
	readonly edit: Edit | undefined;
	readonly onRemoved: () => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const sheet = useSheet();
	const doc = webAddress(row.docUrl);
	if (write === undefined && edit === undefined && doc === undefined) return null;
	return (
		<>
			<Menu.Root popup={popup}>
				<Menu.Trigger render={<BarButton label={t("more")} plain />}>
					<MoreHorizIcon />
				</Menu.Trigger>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup data-blogs-reader-menu="">
							{write === undefined ? null : (
								<>
									<Menu.Item icon={<LayersIcon />} onClick={() => sheet.open("topic")}>
										{t("changeTopic")}
									</Menu.Item>
									<Menu.Item icon={<EditIcon />} onClick={() => sheet.open("tags")}>
										{t("editTags")}
									</Menu.Item>
								</>
							)}
							{doc === undefined ? null : (
								<Menu.LinkItem
									closeOnClick
									href={doc.href}
									icon={<OpenInNewIcon />}
									rel="noreferrer noopener"
									target="_blank"
								>
									{t("claudeDoc")}
								</Menu.LinkItem>
							)}
							{edit === undefined ? null : (
								<>
									{write === undefined && doc === undefined ? null : <Menu.Separator />}
									<Menu.Item icon={<DeleteIcon />} onClick={() => sheet.open("remove")}>
										{t("remove")}
									</Menu.Item>
								</>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{write !== undefined && sheet.isOpen("topic") ? (
				<SheetFrame onClose={() => sheet.close()} title={t("changeTopic")}>
					<TopicForm onDone={() => sheet.close()} row={row} topics={topics} write={write} />
				</SheetFrame>
			) : null}
			{write !== undefined && sheet.isOpen("tags") ? (
				<SheetFrame onClose={() => sheet.close()} title={t("editTags")}>
					<Tags row={row} write={write} />
				</SheetFrame>
			) : null}
			{edit !== undefined && sheet.isOpen("remove") ? (
				<ConfirmSheet
					act={t("removeAct")}
					onClose={() => sheet.close()}
					onConfirm={async (ctx) => {
						await edit.removePost({ post: row.post }, ctx);
						onRemoved();
					}}
					text={t("removeText")}
					title={t("removeAsk")}
				/>
			) : null}
		</>
	);
}

/** The post's tags: each can go, a new one is typed. */
function Tags({ row, write }: { readonly row: PostRow; readonly write: Write }) {
	const { t } = useMessages(messages);
	const action = useAction(write);
	const [typed, setTyped] = useState("");
	const change = (add: string[], remove: string[]) =>
		action.overlap((ctx) => write.changeTags({ post: row.post, add, remove }, ctx));
	const add = async () => {
		const tag = typed.trim();
		if (tag === "") return;
		if ((await change([tag], [])).kind === "done") setTyped((now) => (now.trim() === tag ? "" : now));
	};
	return (
		<div className={styles.sheet} data-blogs-tags="">
			{row.tags.length === 0 ? null : (
				<div className={styles.chips}>
					{row.tags.map((tag) => (
						<Chip.Root key={tag} variant="soft">
							<Chip.Label>{tag}</Chip.Label>
							<Chip.Remove aria-label={t("removeTag", tag)} onClick={() => void change([], [tag])} />
						</Chip.Root>
					))}
				</div>
			)}
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void add();
				}}
			>
				<Input
					aria-label={t("addTag")}
					autoFocus
					maxLength={60}
					onChange={(event) => setTyped(event.currentTarget.value)}
					placeholder={t("addTagHint")}
					value={typed}
				/>
			</form>
			<ErrorLine text={action.error} />
		</div>
	);
}
