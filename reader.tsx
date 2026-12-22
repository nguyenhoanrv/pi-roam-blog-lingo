// A post read: the bar that stays in reach, the head that says what the post is, its text (`post-text.tsx`) with its
// contents (`contents.tsx`) and the bar at a selected passage, what to read next, and the reader's chat beside it.
import { Button, Chip, Heading, Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type Access,
	ArrowBackIcon,
	CheckIcon,
	ErrorLine,
	ForumIcon,
	TaskAltIcon,
	useAction,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BarButton } from "./bar-button.tsx";
import { ContentsBeside, ContentsButton, useContents } from "./contents.tsx";
import type { LibraryKind, PostId, PostRow, TopicRow } from "./contract.ts";
import { dateText } from "./dates.ts";
import { directionOf, languageName } from "./languages.ts";
import styles from "./library.module.css";
import type { LibraryProps } from "./library-view.tsx";
import { messages } from "./messages.ts";
import { MissingNotice } from "./missing.tsx";
import { shownAuthor, shownTitle, siteOf, webAddress } from "./own.ts";
import { PassageBar } from "./passage-bar.tsx";
import { useSelectedPassage } from "./passages.ts";
import { type ChatAsk, ChatFrame, type PostChat, usePostChat, useRoomBeside } from "./post-chat.tsx";
import { Post, type Shelf } from "./post-list.tsx";
import { OutLink, PostText } from "./post-text.tsx";
import { ReaderMenu } from "./reader-menu.tsx";
import { keepPlace, scrollerOf } from "./scroller.ts";
import { minutesOf, topicOf } from "./shelves.ts";
import { useTexts } from "./texts-language.ts";

type Read = Access<typeof LibraryKind.contract, "read">;

type ReaderProps = {
	readonly held: LibraryProps["held"];
	/** The post; `undefined`: gone from the library, or never there. */
	readonly row: PostRow | undefined;
	/** What the posts of a list are drawn with. */
	readonly shelf: Shelf | undefined;
	/** The post to read after this one. */
	readonly next: PostRow | undefined;
	/** The same original in other languages. */
	readonly others: readonly PostRow[];
	/** Where the library is open: a chat's session is made there. */
	readonly workspace: WorkspaceId;
	readonly onBack: () => void;
	readonly onTopic: (topic: TopicRow) => void;
};

export function PostReader(props: ReaderProps) {
	const { t } = useMessages(messages);
	const { row, shelf, onBack } = props;
	if (row === undefined || shelf === undefined)
		return (
			<div className={styles.reader}>
				<div className={styles.bar}>
					<Back onBack={onBack} />
				</div>
				<div className={styles.column}>
					<Text>{t("postGone")}</Text>
				</div>
			</div>
		);
	return <OpenPost {...props} row={row} shelf={shelf} />;
}

function Back({ onBack }: { readonly onBack: () => void }) {
	const { t } = useMessages(messages);
	return (
		<Button
			className={styles.quiet}
			density="compact"
			hierarchy="tertiary"
			iconStart={<ArrowBackIcon />}
			onClick={onBack}
		>
			{t("back")}
		</Button>
	);
}

/** A post there to read. */
function OpenPost({
	held,
	row,
	shelf,
	next,
	others,
	workspace,
	onBack,
	onTopic,
}: ReaderProps & { readonly row: PostRow; readonly shelf: Shelf }) {
	const { t } = useMessages(messages);
	const { write, edit } = held.can;
	const { read, topics } = shelf;
	const split = useRef<HTMLDivElement>(null);
	const text = useRef<HTMLDivElement>(null);
	const chat = usePostChat(read, row.post, workspace);
	const beside = useRoomBeside(split);
	const { selected, dismiss, hold } = useSelectedPassage(text);
	const contents = useContents(text, split);
	const isRead = shelf.marks.has(row.post);
	// The reader's place in the text, noted before the chat changes the text's width and put back right after.
	const place = useRef<() => void>(undefined);
	const keep = (at?: Node) => {
		if (!beside || text.current === null) return;
		const head = split.current?.querySelector("[data-blogs-bar]")?.getBoundingClientRect().bottom ?? 0;
		place.current = keepPlace(text.current, head, at);
	};
	useLayoutEffect(() => {
		place.current?.();
		place.current = undefined;
	});
	const ask = (wanted: ChatAsk) => {
		if (chat.shown === undefined) keep(selected?.range.startContainer);
		dismiss();
		chat.open(wanted);
	};
	const shown: PostChat = {
		...chat,
		close: () => {
			keep();
			chat.close();
		},
	};
	const narrow = useNarrowViewport();
	const chatOpen = chat.shown !== undefined;
	const toggle = () => (chatOpen ? shown.close() : ask({}));
	const top = useRef<HTMLDivElement>(null);
	const scrolled = useScrolledPast(top);
	const topic = topicOf(row, topics);
	return (
		<div className={styles.split} ref={split}>
			<article
				className={styles.reader}
				data-blogs-reader={row.post}
				data-chat={chatOpen && beside ? "" : undefined}
			>
				<div ref={top} />
				<div className={styles.bar} data-blogs-bar="" data-scrolled={scrolled ? "" : undefined}>
					<Back onBack={onBack} />
					<div className={styles.actions}>
						{contents.parts.length === 0 ? null : <ContentsButton contents={contents} />}
						{narrow ? (
							<BarButton aria-expanded={chatOpen} label={t("chat")} onClick={toggle}>
								<ForumIcon />
							</BarButton>
						) : (
							<Button
								aria-expanded={chatOpen}
								className={styles.quiet}
								density="compact"
								hierarchy="tertiary"
								iconStart={<ForumIcon />}
								onClick={toggle}
							>
								{t("chat")}
							</Button>
						)}
						<MarkToggle isRead={isRead} post={row.post} read={read} />
						<ReaderMenu edit={edit} onRemoved={onBack} row={row} topics={topics} write={write} />
					</div>
				</div>
				<div className={styles.page}>
					<div className={styles.column}>
						<header className={styles.postHead}>
							{topic === undefined ? null : (
								<button className={styles.topicLink} onClick={() => onTopic(topic)} type="button">
									{topic.name}
								</button>
							)}
							<Heading className={styles.postTitle} dir="auto" level={1} size={1}>
								{shownTitle(row.title)}
							</Heading>
							{row.summary === "" ? null : (
								<p className={styles.lede} dir={directionOf(row.language)} lang={row.language}>
									{row.summary}
								</p>
							)}
							<Facts onOpen={shelf.onOpen} others={others} row={row} words={shelf.lengths.get(row.post)} />
							{row.tags.length === 0 ? null : (
								<div className={styles.chips}>
									{row.tags.map((tag) => (
										<Chip.Root density="compact" key={tag} variant="soft">
											<Chip.Label>{tag}</Chip.Label>
										</Chip.Root>
									))}
								</div>
							)}
						</header>
						{row.missing.length === 0 ? null : <MissingNotice missing={row.missing} />}
						<div className={styles.textBox}>
							<PostText onDrawn={contents.drawn} read={read} row={row} text={text} />
							{selected === undefined ? null : (
								<PassageBar
									hold={hold}
									onAsk={() => ask({ quote: selected.passage })}
									onDismiss={dismiss}
									onExplain={() => ask({ explain: selected.passage })}
									selected={selected}
									text={text}
								/>
							)}
						</div>
						<footer className={styles.foot}>
							<MarkButton isRead={isRead} post={row.post} read={read} />
							{next === undefined || topic === undefined ? null : (
								<section aria-label={t("nextIn", topic.name)} className={styles.next}>
									<Text className={styles.muted}>{t("nextIn", topic.name)}</Text>
									<Post item={{ row: next, snippet: "" }} shelf={{ ...shelf, write: undefined }} size="full" />
								</section>
							)}
						</footer>
					</div>
					{contents.parts.length === 0 ? null : <ContentsBeside contents={contents} />}
				</div>
			</article>
			<ChatFrame beside={beside} box={split} chat={shown} keep={keep} />
		</div>
	);
}

/** One line on the post: who, when, how long, and the places it stands at, each a link to it. */
function Facts({
	row,
	words,
	others,
	onOpen,
}: {
	readonly row: PostRow;
	readonly words: number | undefined;
	readonly others: readonly PostRow[];
	readonly onOpen: (post: PostId) => void;
}) {
	const { t } = useMessages(messages);
	const texts = useTexts();
	const author = shownAuthor(row.author);
	const sites = [row.sourceUrl, ...row.alternateUrls].flatMap((url) => {
		const address = webAddress(url);
		return address === undefined ? [] : [address];
	});
	const name = author.others ? t("andOthers", author.name) : author.name;
	const day = (...date: [number, number, number]) => t("date", ...date);
	return (
		<p className={`${styles.postFacts} ${styles.factLine}`} data-blogs-facts="">
			{name === "" ? null : <span title={name === row.author ? undefined : row.author}>{name}</span>}
			<span>{t("translatedOn", dateText(row.translatedAt, day))}</span>
			{row.publishedAt === "" ? null : <span>{t("publishedOn", dateText(row.publishedAt, day))}</span>}
			{words === undefined ? null : <span>{t("minutes", minutesOf(words))}</span>}
			{sites.map((address) => (
				<span key={address.href}>
					<OutLink address={address} className={styles.siteLink} label={t("sourceAt", siteOf(address.href))}>
						{siteOf(address.href)}
					</OutLink>
				</span>
			))}
			{others.length === 0 ? null : (
				<span>
					{t("alsoIn")}{" "}
					{others.map(({ post, language }, at) => (
						<Fragment key={post}>
							{at === 0 ? null : ", "}
							<button className={styles.textLink} onClick={() => onOpen(post)} type="button">
								{languageName(language, texts)}
							</button>
						</Fragment>
					))}
				</span>
			)}
		</p>
	);
}

/** Whether `mark`, a line of no height, was scrolled out over the view's top. */
function useScrolledPast(mark: { readonly current: HTMLElement | null }): boolean {
	const [past, setPast] = useState(false);
	useEffect(() => {
		const element = mark.current;
		if (element === null) return;
		const seen = new IntersectionObserver(
			([entry]) => {
				if (entry !== undefined) setPast(!entry.isIntersecting && entry.boundingClientRect.top < innerHeight / 2);
			},
			{ root: scrollerOf(element) },
		);
		seen.observe(element);
		return () => seen.disconnect();
	}, [mark]);
	return past;
}

type Mark = { readonly read: Read; readonly post: PostId; readonly isRead: boolean };

/** The reader's own mark, in the bar: pressed while the post is marked as read. */
function MarkToggle({ read, post, isRead }: Mark) {
	const { t } = useMessages(messages);
	const action = useAction(read);
	return (
		<>
			<ErrorLine text={action.error} />
			<BarButton
				aria-pressed={isRead}
				className={styles.mark}
				label={t("isRead")}
				onClick={() => void action.run((ctx) => read.markRead({ post, read: !isRead }, ctx))}
				tip={t(isRead ? "markUnread" : "markRead")}
			>
				<TaskAltIcon />
			</BarButton>
		</>
	);
}

/** The same at the text's end, in words. */
function MarkButton({ read, post, isRead }: Mark) {
	const { t } = useMessages(messages);
	const action = useAction(read);
	return (
		<div>
			<Button
				className={isRead ? styles.quiet : undefined}
				hierarchy={isRead ? "tertiary" : "secondary"}
				iconStart={<CheckIcon />}
				onClick={() => void action.run((ctx) => read.markRead({ post, read: !isRead }, ctx))}
				pending={action.pending}
			>
				{t(isRead ? "markUnread" : "markRead")}
			</Button>
			<ErrorLine text={action.error} />
		</div>
	);
}
