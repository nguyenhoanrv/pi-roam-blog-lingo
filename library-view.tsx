// The library's view: the front page, or the post the address names (`reader.tsx`). The rows come whole and live: the
// topics, the months and the filters are the page's; the search is the server's (`search`: every post's text), asked
// again as the person types and when a post is saved.
import { Button, Heading, IconButton, SegmentedControl } from "@earendil-works/elanor-react";
import {
	CheckIcon,
	DownloadIcon,
	ErrorLine,
	ExpandMoreIcon,
	LayersIcon,
	Menu,
	MoreHorizIcon,
	PublicIcon,
	SearchField,
	SettingsIcon,
	type ThingViewProps,
	UploadFileIcon,
	useAction,
	useMessages,
	usePageSlot,
	usePopup,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LibraryKind, PostId, PostRow, Settings } from "./contract.ts";
import { Empty } from "./empty.tsx";
import { ExportSheet } from "./export-sheet.tsx";
import { ImportSheet } from "./import-sheet.tsx";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { type Item, PostRows, Section, type Shelf, SmallTopics, TopicSection } from "./post-list.tsx";
import { PostReader } from "./reader.tsx";
import { scrollerOf, shownIn } from "./scroller.ts";
import { SettingsSheet, TextsSheet } from "./settings-sheet.tsx";
import {
	byMonth,
	bySize,
	inOrder,
	inOtherLanguages,
	isUnder,
	newestFirst,
	nextUnread,
	type Picked,
	tagsIn,
	topicOf,
} from "./shelves.ts";
import { TopicNav } from "./topic-nav.tsx";
import { TopicsSheet } from "./topics-sheet.tsx";
import { TranslateSheet } from "./translate-sheet.tsx";
import { type Filters, type Layout, LibraryFilters, LibraryLayout, NO_FILTERS } from "./web-plugin.ts";

/** What the view reads: the posts, their topics and lengths, the reader's marks, there with its first render. */
export const LIBRARY_READ = ["posts", "topics", "lengths", "settings", "readPosts"] as const;

export type LibraryProps = ThingViewProps<typeof LibraryKind, typeof LIBRARY_READ, PostId | null>;

/** The library: the post the address names, else the front page. */
export function LibraryScreen(props: LibraryProps) {
	const { held, route, thing } = props;
	const { rows } = held.data.posts;
	const { settings } = held.data;
	const marks = held.data.readPosts.rows;
	const read = useMemo(() => new Set(marks.map(({ post }) => post)), [marks]);
	const shelves = held.data.topics.rows;
	const topics = useMemo(() => inOrder(shelves, rows), [shelves, rows]);
	const words = held.data.lengths.rows;
	const lengths = useMemo(() => new Map(words.map((one) => [one.post, one.words])), [words]);
	const [, setFilters] = usePageSlot(LibraryFilters, thing);
	const { can } = held;
	const { go } = route;
	const shelf = useMemo<Shelf | undefined>(
		() =>
			can.read === undefined
				? undefined
				: {
						topics,
						marks: read,
						lengths,
						manyLanguages: new Set(rows.map(({ language }) => language)).size > 1,
						read: can.read,
						write: can.write,
						onOpen: (post) => go(post),
					},
		[can.read, can.write, topics, read, lengths, rows, go],
	);
	const shown = route.value;
	if (shown === null) return <Library {...props} settings={settings} shelf={shelf} />;
	const row = rows.find(({ post }) => post === shown);
	return (
		<PostReader
			held={held}
			key={shown}
			next={row === undefined ? undefined : nextUnread(row, rows, read)}
			others={row === undefined ? [] : inOtherLanguages(row, rows)}
			onBack={() => go(null)}
			onTopic={({ topic }) => {
				setFilters({ ...NO_FILTERS, topic });
				go(null);
			}}
			row={row}
			shelf={shelf}
			workspace={props.workspace}
		/>
	);
}

/** What a page without Read has: nothing. */
const NO_SHELF: Pick<Shelf, "topics" | "marks" | "onOpen"> = { topics: [], marks: new Set(), onOpen: () => {} };

/** How long a pause in typing asks the search. */
const SEARCH_PAUSE_MS = 200;

/** The front page: the topics, and the posts under them, by date or found by a search. */
function Library({
	thing,
	workspace,
	held,
	shelf,
	settings,
}: LibraryProps & { readonly shelf: Shelf | undefined; readonly settings: Settings }) {
	const { t } = useMessages(messages);
	const posts = held.data.posts.rows;
	const { topics, marks, onOpen: open } = shelf ?? NO_SHELF;
	const [filters, setFilters] = usePageSlot(LibraryFilters, thing);
	const [layout, setLayout] = usePageSlot(LibraryLayout, thing);
	const change = (next: Partial<Filters>) => setFilters((now) => ({ ...now, ...next }));
	const search = useSearch(held, filters.query, posts);
	const sheet = useSheet();
	const page = useRef<HTMLDivElement>(null);
	const { read, write, edit } = held.can;
	const unsorted = posts.filter((row) => topicOf(row, topics) === undefined).length;
	// A topic removed since, or `none` once every post is sorted, picks nothing.
	const wanted = filters.topic ?? null;
	const picked =
		wanted === null || (wanted === "none" ? unsorted > 0 : topics.some(({ topic }) => topic === wanted))
			? wanted
			: null;
	const tags = useMemo(
		() => (picked === null ? [] : tagsIn(posts.filter((row) => isUnder(row, picked, topics)))),
		[posts, picked, topics],
	);
	const tag = tags.some((one) => one.tag === filters.tag) ? filters.tag : null;
	const shown = useMemo(() => {
		const byId = new Map(posts.map((row) => [row.post, row]));
		const found: readonly Item[] =
			search.hits === undefined
				? newestFirst(posts).map((row) => ({ row, snippet: "" }))
				: search.hits.flatMap(({ post, snippet }) => {
						const row = byId.get(post);
						return row === undefined ? [] : [{ row, snippet }];
					});
		return found.filter(
			({ row }) =>
				(picked === null || isUnder(row, picked, topics)) &&
				(tag === null || row.tags.includes(tag)) &&
				!(filters.unread && marks.has(row.post)),
		);
	}, [posts, search.hits, picked, topics, tag, filters.unread, marks]);
	const pick = (topic: Picked | null) => {
		change({ topic, tag: null });
		// From far down a list the new one is read from its start.
		const top = page.current;
		if (top === null) return;
		const scroller = scrollerOf(top);
		if (top.getBoundingClientRect().top < shownIn(scroller).top) scroller.scrollTop = 0;
	};
	const empty = posts.length === 0;
	return (
		<div className={styles.view} data-blogs-library="" ref={page}>
			<header className={styles.head}>
				<Heading className={styles.title} level={2} size={4}>
					{t("kindTitle")}
				</Heading>
				{empty ? null : (
					<div className={styles.search}>
						<SearchField
							autoFocus={false}
							clearLabel={t("clearSearch")}
							data={{ "data-blogs-search": "" }}
							onChange={(query) => change({ query })}
							placeholder={t("search")}
							value={filters.query}
						/>
					</div>
				)}
				{write === undefined ? null : (
					<Button className={styles.translate} onClick={() => sheet.open("translate")}>
						{t("translate")}
					</Button>
				)}
				<MoreActions editor={edit !== undefined} empty={empty} onPick={(what) => sheet.open(what)} />
			</header>
			{empty || shelf === undefined ? (
				<Empty
					text={t(edit === undefined && write === undefined ? "emptyReader" : "emptyText")}
					title={t("empty")}
				/>
			) : (
				<div className={styles.columns} data-topics={topics.length === 0 ? undefined : ""}>
					{topics.length === 0 ? null : (
						<TopicNav
							entries={[
								{ picked: null, name: t("allTopics"), count: posts.length },
								...topics.map(({ topic, name }) => ({
									picked: topic,
									name,
									count: posts.filter((row) => row.topic === topic).length,
								})),
								...(unsorted === 0 ? [] : [{ picked: "none" as const, name: t("unsorted"), count: unsorted }]),
							]}
							onPick={pick}
							picked={picked}
						/>
					)}
					<div className={styles.posts}>
						<div className={styles.controls}>
							<output className={styles.count}>
								{search.pending ? t("searching") : t("postCount", shown.length)}
							</output>
							<div className={styles.filters}>
								{tags.length === 0 ? null : (
									<TagFilter onPick={(next) => change({ tag: next })} tag={tag} tags={tags} />
								)}
								<Button
									aria-pressed={filters.unread}
									className={styles.filter}
									density="compact"
									hierarchy="tertiary"
									onClick={() => change({ unread: !filters.unread })}
								>
									{t("unread")}
								</Button>
								<SegmentedControl.Root<Layout>
									aria-label={t("layout")}
									density="compact"
									onValueChange={([next]) => {
										if (next !== undefined) setLayout(next);
									}}
									value={[layout]}
								>
									<SegmentedControl.Item value="topic">{t("byTopic")}</SegmentedControl.Item>
									<SegmentedControl.Item value="date">{t("byDate")}</SegmentedControl.Item>
								</SegmentedControl.Root>
							</div>
						</div>
						{search.error === undefined ? null : (
							<div className={styles.problem}>
								<ErrorLine text={search.error} />
								<Button density="compact" hierarchy="tertiary" onClick={search.again}>
									{t("retry")}
								</Button>
							</div>
						)}
						{shown.length === 0 ? (
							search.pending || search.error !== undefined ? null : (
								<Empty text={t("noMatchText")} title={t("noMatch")}>
									<Button hierarchy="secondary" onClick={() => setFilters(NO_FILTERS)}>
										{t("clearFilters")}
									</Button>
								</Empty>
							)
						) : layout === "date" ? (
							byMonth(shown).map(({ month, posts }) => (
								<Section key={month} name={t("month", ...monthOf(month))}>
									<PostRows items={posts} shelf={shelf} />
								</Section>
							))
						) : picked !== null || search.hits !== undefined || topics.length === 0 ? (
							<PostRows items={shown} shelf={shelf} />
						) : (
							bySize(
								[
									...topics.map(({ topic, name }) => ({ picked: topic as Picked, name })),
									{ picked: "none" as const, name: t("unsorted") },
								]
									.map((one) => ({
										...one,
										items: shown.filter(({ row }) => isUnder(row, one.picked, topics)),
									}))
									.filter(({ items }) => items.length > 0),
							).map(({ small, topics }) =>
								small ? (
									<SmallTopics key={topics[0]!.picked} shelf={shelf} topics={topics} />
								) : (
									topics.map(({ picked, name, items }) => (
										<TopicSection
											items={items}
											key={picked}
											name={name}
											onAll={() => pick(picked)}
											shelf={shelf}
										/>
									))
								),
							)
						)}
					</div>
				</div>
			)}
			{edit !== undefined && sheet.isOpen("import") ? (
				<ImportSheet edit={edit} onClose={() => sheet.close()} settings={settings} />
			) : null}
			{edit !== undefined && sheet.isOpen("export") ? (
				<ExportSheet edit={edit} onClose={() => sheet.close()} />
			) : null}
			{edit !== undefined && sheet.isOpen("settings") ? (
				<SettingsSheet edit={edit} onClose={() => sheet.close()} settings={settings} />
			) : null}
			{sheet.isOpen("texts") ? <TextsSheet onClose={() => sheet.close()} /> : null}
			{edit !== undefined && write !== undefined && sheet.isOpen("topics") ? (
				<TopicsSheet edit={edit} onClose={() => sheet.close()} posts={posts} topics={topics} write={write} />
			) : null}
			{write !== undefined && read !== undefined && sheet.isOpen("translate") ? (
				<TranslateSheet
					onClose={() => sheet.close()}
					onOpenPost={open}
					settings={settings}
					read={read}
					topics={topics}
					workspace={workspace}
					write={write}
				/>
			) : null}
		</div>
	);
}

/** `YYYY-MM` as the year and month a text takes. */
function monthOf(month: string): [month: number, year: number] {
	return [Number(month.slice(5)), Number(month.slice(0, 4))];
}

/** What is done now and then, folded behind ⋯. */
function MoreActions({
	empty,
	editor,
	onPick,
}: {
	/** There is no post yet: nothing to export. */
	readonly empty: boolean;
	/** The person may arrange, import and set up; else only choose what they read the page in. */
	readonly editor: boolean;
	readonly onPick: (what: "import" | "export" | "topics" | "settings" | "texts") => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger render={<IconButton aria-label={t("more")} />}>
				<MoreHorizIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup>
						{editor ? (
							<>
								<Menu.Item icon={<LayersIcon />} onClick={() => onPick("topics")}>
									{t("arrangeTopics")}
								</Menu.Item>
								<Menu.Item icon={<DownloadIcon />} onClick={() => onPick("import")}>
									{t("importPosts")}
								</Menu.Item>
								{empty ? null : (
									<Menu.Item icon={<UploadFileIcon />} onClick={() => onPick("export")}>
										{t("exportPosts")}
									</Menu.Item>
								)}
								<Menu.Item icon={<SettingsIcon />} onClick={() => onPick("settings")}>
									{t("settings")}
								</Menu.Item>
								<Menu.Separator />
							</>
						) : null}
						<Menu.Item icon={<PublicIcon />} onClick={() => onPick("texts")}>
							{t("textsLanguage")}
						</Menu.Item>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** The tags in use under the topic picked, one of them to keep. */
function TagFilter({
	tags,
	tag,
	onPick,
}: {
	readonly tags: ReturnType<typeof tagsIn>;
	readonly tag: string | null;
	readonly onPick: (tag: string | null) => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const entry = (one: string | null, name: string, count?: number) => (
		<Menu.Item
			aria-current={one === tag ? "true" : undefined}
			endAdornment={one === tag ? <CheckIcon /> : count}
			key={name}
			onClick={() => onPick(one)}
		>
			{name}
		</Menu.Item>
	);
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<Button
						className={styles.filter}
						data-on={tag === null ? undefined : ""}
						density="compact"
						hierarchy="tertiary"
						iconEnd={<ExpandMoreIcon />}
					/>
				}
			>
				{tag === null ? t("tags") : t("tagOn", tag)}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup className={styles.longMenu}>
						{entry(null, t("allTags"))}
						{tags.map((one) => entry(one.tag, one.tag, one.count))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

type Search = {
	/** The posts found, the best first; `undefined` while nothing is asked or the first answer is on its way. */
	readonly hits: readonly { readonly post: PostId; readonly snippet: string }[] | undefined;
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly again: () => void;
};

/** The answer to `query`, asked after a pause in typing and again when `posts` change; the latest question wins. */
function useSearch(held: LibraryProps["held"], query: string, posts: readonly PostRow[]): Search {
	const asked = query.trim();
	const read = held.can.read;
	const { overlap } = useAction(read);
	const [answer, setAnswer] = useState<{
		readonly to: string;
		readonly hits: Search["hits"];
		readonly error?: string;
	}>();
	const [tries, setTries] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `posts` and `tries` ask again, unread here
	useEffect(() => {
		if (asked === "" || read === undefined) return;
		let current = true;
		const timer = setTimeout(async () => {
			const result = await overlap((ctx) => read.search({ query: asked }, ctx));
			if (!current) return;
			setAnswer(
				result.kind === "done" ? { to: asked, hits: result.value } : { to: asked, hits: [], error: result.error },
			);
		}, SEARCH_PAUSE_MS);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [asked, read, overlap, posts, tries]);
	if (asked === "") return IDLE;
	const pending = answer?.to !== asked;
	return {
		// While the next answer is on its way the last one stays, so the list doesn't jump at each key.
		hits: answer?.hits ?? [],
		pending,
		error: pending ? undefined : answer?.error,
		again: () => {
			setAnswer(undefined);
			setTries((now) => now + 1);
		},
	};
}

const IDLE: Search = { hits: undefined, pending: false, error: undefined, again: () => {} };
