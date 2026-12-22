// The chat beside a post: the reader's one session about it (`LibraryKind.openChat`), asked for only by a press.
// `usePostChat` keeps what was asked and what came of it; `ChatFrame` draws it beside the post where there is room, else
// in a sheet that Back closes; `Conversation` is the session's main conversation alone (its transcript and composer), not
// the coding app's frame around one.
import { Button, IconButton, Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import {
	type Access,
	CloseIcon,
	ErrorLine,
	OpenInFullIcon,
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import {
	MainConversationOf,
	type MainConversationTold,
	NOT_TOLD,
	useNearestDefaults,
} from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	type Quote,
	SessionComposer,
	type SessionComposerHandle,
	Transcript,
	TranscriptDock,
	useMarkRead,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { quotedPassage } from "./chat-words.ts";
import type { LibraryKind, Passage, PostId } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { scrollerOf } from "./scroller.ts";
import { useTexts } from "./texts-language.ts";
import { ChatWidth } from "./web-plugin.ts";

type Read = Access<typeof LibraryKind.contract, "read">;

/** The chat as the page has it. */
type Shown =
	| { readonly kind: "opening" }
	| { readonly kind: "open"; readonly session: WorkspaceId }
	| { readonly kind: "noModel" }
	| { readonly kind: "failed"; readonly error: string };

/** What a press asks of the chat: nothing more than to show, a passage explained, or one quoted in the composer. */
export type ChatAsk = { readonly explain?: Passage; readonly quote?: Passage };

export type PostChat = {
	/** `undefined` while closed. */
	readonly shown: Shown | undefined;
	/** A passage waiting for the composer, `key` new for each. */
	readonly quote: { readonly key: number; readonly passage: Passage } | undefined;
	/** The request to explain it couldn't be sent: its passage waits in the composer. */
	readonly notSent: boolean;
	readonly open: (ask: ChatAsk) => void;
	readonly again: () => void;
	readonly gone: (session: WorkspaceId) => void;
	readonly quoted: () => void;
	readonly close: () => void;
};

/** The reader's chat about `post` (see the file's head), opened where the library is open, in `workspace`. */
export function usePostChat(read: Read, post: PostId, workspace: WorkspaceId): PostChat {
	const { overlap } = useAction(read);
	const texts = useTexts();
	const nearest = useNearestDefaults(workspace);
	const offered = useSessionModels(workspace, "new");
	const [shown, setShown] = useState<Shown>();
	const [quote, setQuote] = useState<PostChat["quote"]>();
	const [notSent, setNotSent] = useState(false);
	const last = useRef<ChatAsk>({});
	const quotes = useRef(0);
	// Known only once both answered: left out until then, and the server takes the place's default.
	const model =
		nearest.kind !== "ready"
			? undefined
			: (nearest.defaults?.model ?? (offered.kind === "ready" ? firstOffered(offered.rows) : undefined));
	const ask = async (wanted: ChatAsk) => {
		last.current = wanted;
		setNotSent(false);
		const { explain } = wanted;
		const give = (passage: Passage) => setQuote({ key: ++quotes.current, passage });
		if (wanted.quote !== undefined) give(wanted.quote);
		setShown((now) => (now?.kind === "open" ? now : { kind: "opening" }));
		const answer = await overlap((ctx) =>
			read.openChat(
				{ post, texts, ...(model === undefined ? {} : { model }), ...(explain === undefined ? {} : { explain }) },
				ctx,
			),
		);
		if (answer.kind === "failed") return setShown({ kind: "failed", error: answer.error });
		if (answer.value.kind === "noModel") return setShown({ kind: "noModel" });
		const { session, sent } = answer.value;
		// Closed meanwhile: the chat is there for the next press.
		setShown((now) => (now === undefined ? now : { kind: "open", session }));
		if (explain !== undefined && !sent) {
			setNotSent(true);
			give(explain);
		}
	};
	// The session shown that turned out gone: another is asked for once, so a host refusing each never loops.
	const replaced = useRef<WorkspaceId>(undefined);
	return {
		shown,
		quote,
		notSent,
		open: (wanted) => void ask(wanted),
		again: () => void ask(last.current),
		gone: (session) => {
			if (replaced.current !== undefined) return setShown({ kind: "failed", error: "" });
			replaced.current = session;
			setShown({ kind: "opening" });
			void ask({});
		},
		quoted: () => setQuote(undefined),
		close: () => {
			setShown(undefined);
			setQuote(undefined);
		},
	};
}

/** The narrowest a post and its chat stand side by side, in pixels: below it the chat is a sheet. */
const BESIDE_MIN = 720;
const CHAT_MIN = 320;
const CHAT_MAX = 720;
const POST_MIN = 360;

/** Whether `box` has room for a post and its chat side by side, as it is now; until measured, as the viewport has. */
export function useRoomBeside(box: RefObject<HTMLElement | null>): boolean {
	const narrow = useNarrowViewport();
	const [room, setRoom] = useState(true);
	useLayoutEffect(() => {
		const element = box.current;
		if (element === null) return;
		const measure = () => {
			const width = element.clientWidth;
			if (width > 0) setRoom(width >= BESIDE_MIN);
		};
		measure();
		const sizes = new ResizeObserver(measure);
		sizes.observe(element);
		return () => sizes.disconnect();
	}, [box]);
	return room && !narrow;
}

/** `chat` beside the post in `box` (`beside`), or in a sheet; nothing while closed. */
export function ChatFrame({
	chat,
	beside,
	box,
	keep,
}: {
	readonly chat: PostChat;
	readonly beside: boolean;
	readonly box: RefObject<HTMLElement | null>;
	/** Called before the chat changes the post's width: the reader's place in it is kept. */
	readonly keep: () => void;
}) {
	const { t } = useMessages(messages);
	const isOpen = chat.shown !== undefined;
	const { open, close, isOpen: sheetOpen } = useSheet();
	const closeChat = useRef(chat.close);
	useLayoutEffect(() => {
		closeChat.current = chat.close;
	});
	useEffect(() => {
		if (!isOpen || beside) return;
		let mine = true;
		open("chat", {
			// Closed by the person (Back, ×): the chat is. Closed here (it moved beside the post): it isn't.
			ended: () => {
				if (mine) closeChat.current();
			},
		});
		return () => {
			mine = false;
			close();
		};
	}, [isOpen, beside, open, close]);
	if (!isOpen) return null;
	if (beside)
		return (
			<BesidePane box={box} keep={keep} title={t("chat")}>
				<ChatHead chat={chat} onClose={chat.close} />
				<ChatBody chat={chat} />
			</BesidePane>
		);
	return sheetOpen("chat") ? (
		<SheetFrame onClose={() => close()} title={t("chat")}>
			<div className={styles.chatSheet} data-blogs-chat="sheet">
				<ChatBody chat={chat} />
			</div>
		</SheetFrame>
	) : null;
}

/** The chat's column beside the post: as tall as the view shows, in sight while the post scrolls, its width the reader's. */
function BesidePane({
	box,
	keep,
	title,
	children,
}: {
	readonly box: RefObject<HTMLElement | null>;
	readonly keep: () => void;
	readonly title: string;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const pane = useRef<HTMLElement>(null);
	const [asked, setAsked] = usePageSlot(ChatWidth);
	const room = (box.current?.clientWidth ?? 0) - POST_MIN;
	const most = Math.max(CHAT_MIN, Math.min(CHAT_MAX, room > 0 ? room : CHAT_MAX));
	const width = Math.max(CHAT_MIN, Math.min(asked, most));
	const resize = (next: number) => {
		keep();
		setAsked(Math.round(Math.max(CHAT_MIN, Math.min(next, most))));
	};
	useLayoutEffect(() => {
		const element = pane.current;
		const around = box.current;
		if (element === null || around === null) return;
		const scroller = scrollerOf(around);
		const measure = () => {
			// Where the box starts in what scrolls: the pane sticks there, and ends as far from the view's foot.
			const start = around.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
			element.style.setProperty("--chat-start", `${Math.max(0, start)}px`);
			element.style.setProperty("--chat-room", `${scroller.clientHeight}px`);
		};
		measure();
		const sizes = new ResizeObserver(measure);
		sizes.observe(scroller);
		return () => sizes.disconnect();
	}, [box]);
	return (
		<aside
			aria-label={title}
			className={styles.chat}
			data-blogs-chat="beside"
			ref={pane}
			style={{ inlineSize: width }}
		>
			{/* biome-ignore lint/a11y/useSemanticElements: a separator that moves is no `hr` */}
			<div
				aria-label={t("chatResize")}
				aria-orientation="vertical"
				aria-valuemax={most}
				aria-valuemin={CHAT_MIN}
				aria-valuenow={width}
				className={styles.chatEdge}
				onKeyDown={(event) => {
					const step = event.key === "ArrowLeft" ? 24 : event.key === "ArrowRight" ? -24 : 0;
					if (step === 0) return;
					event.preventDefault();
					resize(width + step);
				}}
				onPointerDown={(event) => {
					if (event.button !== 0) return;
					event.preventDefault();
					event.currentTarget.setPointerCapture(event.pointerId);
				}}
				onPointerMove={(event) => {
					const element = pane.current;
					if (element === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
					resize(element.getBoundingClientRect().right - event.clientX);
				}}
				role="separator"
				tabIndex={0}
			/>
			{children}
		</aside>
	);
}

function ChatHead({ chat, onClose }: { readonly chat: PostChat; readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const session = chat.shown?.kind === "open" ? chat.shown.session : undefined;
	return (
		<div className={styles.chatHead}>
			<h2 className={styles.chatTitle}>{t("chat")}</h2>
			{session === undefined ? null : (
				<IconButton
					aria-label={t("chatFull")}
					onClick={() => links.open({ kind: "workspace", workspace: session })}
					title={t("chatFull")}
				>
					<OpenInFullIcon />
				</IconButton>
			)}
			<IconButton aria-label={t("chatClose")} onClick={onClose} title={t("chatClose")}>
				<CloseIcon />
			</IconButton>
		</div>
	);
}

/** What came of opening the chat: its conversation, or why there is none and what to do. */
function ChatBody({ chat }: { readonly chat: PostChat }) {
	const { t } = useMessages(messages);
	const { shown } = chat;
	switch (shown?.kind) {
		case undefined:
			return null;
		case "opening":
			return <output className={styles.chatNote}>{t("chatOpening")}</output>;
		case "noModel":
		case "failed":
			return (
				<div className={styles.chatNote}>
					{shown.kind === "noModel" ? (
						<Text>{t("chatNoModel")}</Text>
					) : (
						<ErrorLine text={shown.error === "" ? t("chatGone") : shown.error} />
					)}
					<Button density="compact" hierarchy="secondary" onClick={chat.again}>
						{t("retry")}
					</Button>
				</div>
			);
		case "open":
			return (
				<>
					<ErrorLine text={chat.notSent ? t("explainNotSent") : undefined} />
					<Conversation chat={chat} key={shown.session} session={shown.session} />
				</>
			);
	}
}

const NO_READ = [] as const;

/** Session `session`'s main conversation: its transcript over its composer, which takes `chat`'s waiting quote. */
function Conversation({ session: workspace, chat }: { readonly session: WorkspaceId; readonly chat: PostChat }) {
	const { t } = useMessages(messages);
	const session = sessionOf(workspace);
	const held = useWorkspace(workspace, NO_READ);
	const [{ main, agent }, setTold] = useState<MainConversationTold>(NOT_TOLD);
	const { onShown } = useMarkRead(session);
	const composer = useRef<SessionComposerHandle>(null);
	const box = useRef<HTMLDivElement>(null);
	const gone = held.kind === "unavailable" || agent?.kind === "unavailable";
	// Archived, deleted or withdrawn while it showed, or since it was opened: another takes its place.
	const { gone: tellGone, quote, quoted } = chat;
	const latest = useRef({ tellGone, quoted });
	useLayoutEffect(() => {
		latest.current = { tellGone, quoted };
	});
	useEffect(() => {
		if (gone) latest.current.tellGone(workspace);
	}, [gone, workspace]);
	useEffect(() => {
		const element = box.current;
		if (quote === undefined || element === null) return;
		const { passage } = quote;
		const notes = [
			...(passage.heading === "" ? [] : [t("inSection", passage.heading)]),
			...(passage.cut ? [t("passageCut")] : []),
		];
		// The composer shows its field once it holds what it needs; a quote given before then is lost.
		const give = () => {
			if (composer.current === null || element.querySelector("[data-composer-field]") === null) return false;
			composer.current.quote({ kind: "text", markdown: quotedPassage(passage, notes) });
			latest.current.quoted();
			return true;
		};
		if (give()) return;
		const waiting = new MutationObserver(() => {
			if (give()) waiting.disconnect();
		});
		waiting.observe(element, { childList: true, subtree: true });
		return () => waiting.disconnect();
	}, [quote, t]);
	const quoteAnswer = useCallback((quoted: Quote) => composer.current?.quote(quoted), []);
	const pickModel = useCallback(() => composer.current?.pickModel(), []);
	const failure = held.kind === "failed" ? held.error : agent?.kind === "failed" ? agent.error : undefined;
	return (
		<div className={styles.conversation} data-blogs-conversation={workspace} ref={box}>
			<MainConversationOf onTold={setTold} session={session} />
			{failure !== undefined ? (
				<ErrorLine text={failure} />
			) : gone ? (
				<output className={styles.chatNote}>{t("chatOpening")}</output>
			) : (
				<AttachDrop to={composer}>
					<div className={styles.conversation}>
						<Transcript
							conversation={main}
							onPickModel={pickModel}
							onQuote={quoteAnswer}
							onShown={onShown}
							session={session}
						/>
						<TranscriptDock>
							{main === undefined ? null : (
								<SessionComposer conversation={main} key={main} ref={composer} session={session} />
							)}
						</TranscriptDock>
					</div>
				</AttachDrop>
			)}
		</div>
	);
}
