// The posts of the front page: a topic's section (one post large, a few beside it), and full rows. A post opens by its
// title, whose button covers the whole of it; its menu stands above that button.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import {
	type Access,
	ErrorLine,
	Menu,
	MoreHorizIcon,
	useAction,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId } from "react";
import type { LibraryKind, PostId, PostRow, TopicRow } from "./contract.ts";
import { Cover } from "./covers.tsx";
import { dateText } from "./dates.ts";
import { directionOf, languageName } from "./languages.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { shownAuthor, shownTitle } from "./own.ts";
import { minutesOf } from "./shelves.ts";
import { useTexts } from "./texts-language.ts";
import { TopicMenu } from "./topic-menu.tsx";

/** A post to show, with where a search found it. */
export type Item = { readonly row: PostRow; readonly snippet: string };

/** What every post of the list is drawn with. */
export type Shelf = {
	readonly topics: readonly TopicRow[];
	/** The posts the reader marked as read. */
	readonly marks: ReadonlySet<PostId>;
	/** Words by post. */
	readonly lengths: ReadonlyMap<PostId, number>;
	/** The library holds posts in more than one language: each says its own. */
	readonly manyLanguages: boolean;
	readonly read: Access<typeof LibraryKind.contract, "read">;
	readonly write: Access<typeof LibraryKind.contract, "write"> | undefined;
	readonly onOpen: (post: PostId) => void;
};

/** How many posts stand beside a section's first. */
const BESIDE = 4;

/** A topic's section: its newest post with a cover large, up to four more beside it, and the way to all of them. */
export function TopicSection({
	name,
	items,
	shelf,
	onAll,
}: {
	readonly name: string;
	readonly items: readonly Item[];
	readonly shelf: Shelf;
	readonly onAll: () => void;
}) {
	const { t } = useMessages(messages);
	const lead = items.find(({ row }) => row.cover) ?? items[0]!;
	const rest = items.filter((item) => item !== lead);
	return (
		<Section
			action={
				rest.length > BESIDE ? (
					<Button density="compact" hierarchy="tertiary" onClick={onAll}>
						{t("seeAll", items.length)}
					</Button>
				) : null
			}
			name={name}
		>
			<div className={styles.shelf}>
				<Post item={lead} shelf={shelf} size="lead" />
				<SmallRows items={rest.slice(0, BESIDE)} shelf={shelf} />
			</div>
		</Section>
	);
}

/** Topics of a post or two, side by side where there is room: many of them take little height. */
export function SmallTopics({
	topics,
	shelf,
}: {
	readonly topics: readonly { readonly picked: string; readonly name: string; readonly items: readonly Item[] }[];
	readonly shelf: Shelf;
}) {
	return (
		<div className={styles.smallTopics}>
			{topics.map(({ picked, name, items }) => (
				<Section key={picked} name={name}>
					<SmallRows items={items} shelf={shelf} />
				</Section>
			))}
		</div>
	);
}

function SmallRows({ items, shelf }: { readonly items: readonly Item[]; readonly shelf: Shelf }) {
	return (
		<ul className={styles.rows}>
			{items.map((item) => (
				<li key={item.row.post}>
					<Post item={item} shelf={shelf} size="small" />
				</li>
			))}
		</ul>
	);
}

/** A part of the page under its name. */
export function Section({
	name,
	action,
	children,
}: {
	readonly name: string;
	readonly action?: ReactNode;
	readonly children: ReactNode;
}) {
	const id = useId();
	return (
		<section aria-labelledby={id} className={styles.section} data-blogs-section={name}>
			<div className={styles.sectionHead}>
				<Heading id={id} level={3} size={6}>
					{name}
				</Heading>
				{action}
			</div>
			{children}
		</section>
	);
}

/** Posts one under another, each with its summary. */
export function PostRows({ items, shelf }: { readonly items: readonly Item[]; readonly shelf: Shelf }) {
	return (
		<ul className={styles.rows} data-blogs-list="">
			{items.map((item) => (
				<li key={item.row.post}>
					<Post item={item} shelf={shelf} size="full" />
				</li>
			))}
		</ul>
	);
}

export function Post({
	item: { row, snippet },
	size,
	shelf: { topics, marks, lengths, manyLanguages, read, write, onOpen },
}: {
	readonly item: Item;
	readonly size: "lead" | "small" | "full";
	readonly shelf: Shelf;
}) {
	const { t } = useMessages(messages);
	const texts = useTexts();
	const title = shownTitle(row.title);
	const isRead = marks.has(row.post);
	const author = shownAuthor(row.author);
	const words = lengths.get(row.post);
	const facts = [
		author.name === "" ? row.site : author.others ? t("andOthers", author.name) : author.name,
		dateText(row.translatedAt, (...day) => t("date", ...day)),
		words === undefined ? "" : t("minutes", minutesOf(words)),
		manyLanguages ? languageName(row.language, texts) : "",
		isRead ? t("isRead") : "",
	].filter((fact) => fact !== "");
	const missing = row.missing.length;
	return (
		<div
			className={styles.post}
			data-blogs-post={row.post}
			data-cover={row.cover ? "" : undefined}
			data-read={isRead ? "" : undefined}
			data-size={size}
		>
			<div className={styles.postText}>
				<button
					className={styles.open}
					data-blogs-open-post=""
					dir="auto"
					onClick={() => onOpen(row.post)}
					type="button"
				>
					{title}
				</button>
				{size === "small" || row.summary === "" ? null : (
					<p className={styles.postSummary} dir={directionOf(row.language)} lang={row.language}>
						{row.summary}
					</p>
				)}
				{snippet === "" ? null : (
					<p className={styles.snippet} dir="auto">
						{snippet}
					</p>
				)}
				<div className={styles.postFoot}>
					<p className={`${styles.facts} ${styles.factLine}`}>
						{facts.map((fact, at) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a fact is its place
							<span key={at}>{fact}</span>
						))}
						{missing === 0 ? null : (
							<span className={styles.lacking}>
								<WarningIcon />
								{t("missingCount", missing)}
							</span>
						)}
					</p>
					{write === undefined ? null : (
						<div className={styles.postMenu}>
							<TopicMenu
								more={<MarkItem isRead={isRead} post={row.post} read={read} />}
								row={row}
								topics={topics}
								trigger={<IconButton aria-label={t("moreFor", title)} density="compact" />}
								write={write}
							>
								<MoreHorizIcon />
							</TopicMenu>
						</div>
					)}
				</div>
			</div>
			{row.cover ? <Cover read={read} row={row} write={write} /> : null}
		</div>
	);
}

function MarkItem({
	read,
	post,
	isRead,
}: {
	readonly read: Shelf["read"];
	readonly post: PostId;
	readonly isRead: boolean;
}) {
	const { t } = useMessages(messages);
	const action = useAction(read);
	return (
		<>
			<Menu.Item onClick={() => void action.run((ctx) => read.markRead({ post, read: !isRead }, ctx))}>
				{t(isRead ? "markUnread" : "markRead")}
			</Menu.Item>
			<ErrorLine text={action.error} />
		</>
	);
}
