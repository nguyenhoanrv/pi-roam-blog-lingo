// A post's text as it is read: its Markdown as Elanor draws it, without the title and the bylines the reader's header
// says already. The text is anyone's, so raw HTML stays text and only web and mail addresses become links (Elanor's
// rules, kept here). A picture is drawn only from the library, asked by its path through the reader's own Read; one the
// library lacks says so in its place, and nothing is loaded from another site.
import type { SafeHref } from "@earendil-works/elanor-markdown/core";
import {
	Markdown,
	type MarkdownComponents,
	type MarkdownContentProps,
	type MarkdownImageProps,
	markdownComponents,
} from "@earendil-works/elanor-markdown/react";
import { Blockquote, Button, Link } from "@earendil-works/elanor-react";
import {
	type Access,
	ErrorLine,
	OpenInNewIcon,
	useAction,
	useMessages,
	useWarmCodeColors,
} from "@earendil-works/pi-roam/v1/web";
import {
	createContext,
	memo,
	type ReactNode,
	type RefObject,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { withoutBylines } from "./bylines.ts";
import type { LibraryKind, PostId, PostRow } from "./contract.ts";
import { directionOf } from "./languages.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { imageAddress, webAddress } from "./own.ts";

type Read = Access<typeof LibraryKind.contract, "read">;

/** The text of `row`, asked anew when it was saved anew; `onDrawn` once it stands in `text`, and at each change. */
export const PostText = memo(function PostText({
	read,
	row,
	text: element,
	onDrawn,
}: {
	readonly read: Read;
	readonly row: PostRow;
	readonly text: RefObject<HTMLDivElement | null>;
	readonly onDrawn: () => void;
}) {
	const { t } = useMessages(messages);
	useWarmCodeColors();
	const { overlap } = useAction(read);
	const [text, setText] = useState<
		| { readonly kind: "loading" }
		| { readonly kind: "failed"; readonly error: string }
		| { readonly kind: "text"; readonly markdown: string }
	>(LOADING);
	const [tries, setTries] = useState(0);
	const { post, updatedAt } = row;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `updatedAt` and `tries` ask again, unread here
	useEffect(() => {
		let current = true;
		void overlap((ctx) => read.readPost({ post }, ctx)).then((result) => {
			if (!current) return;
			setText(
				result.kind === "done"
					? { kind: "text", markdown: result.value.markdown }
					: { kind: "failed", error: result.error },
			);
		});
		return () => {
			current = false;
		};
	}, [read, overlap, post, updatedAt, tries]);
	const pictures = useMemo(() => ({ read, post, updatedAt }), [read, post, updatedAt]);
	const markdown = text.kind === "text" ? text.markdown : undefined;
	const shown = useMemo(
		() => (markdown === undefined ? undefined : withoutBylines(withoutTitle(markdown), row).markdown),
		[markdown, row],
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: told each time other words stand there
	useLayoutEffect(onDrawn, [shown, onDrawn]);
	if (text.kind === "failed")
		return (
			<div className={styles.problem}>
				<ErrorLine text={text.error} />
				<Button
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setText(LOADING);
						setTries((now) => now + 1);
					}}
				>
					{t("retry")}
				</Button>
			</div>
		);
	if (shown === undefined) return <output className={styles.facts}>{t("loading")}</output>;
	return (
		<div
			className={styles.text}
			data-blogs-text=""
			data-selectable=""
			dir={directionOf(row.language)}
			lang={row.language}
			ref={element}
		>
			<Pictures.Provider value={pictures}>
				<Markdown components={COMPONENTS} text={shown} urlTransform={pictureAddress} />
			</Pictures.Provider>
		</div>
	);
});

const LOADING = { kind: "loading" } as const;

/** `markdown` without the level-one heading it opens with: the reader's head says the title. */
function withoutTitle(markdown: string): string {
	return markdown.replace(/^\s*#[ \t]+[^\n]*(?:\n|$)/, "");
}

/** What a picture in the text is asked with; `null` outside a post. */
const Pictures = createContext<{ readonly read: Read; readonly post: PostId; readonly updatedAt: number } | null>(null);

/**
 * Elanor draws a picture only at a web address or a path of this site, so a path of the post is handed to `PostImage`
 * as such a path, which nothing serves or loads: only `PostImage` reads it.
 */
const IN_POST = "/x/hoan.blogs/in-post/";
const NOWHERE = "/x/hoan.blogs/nowhere";

function pictureAddress(url: string, kind: "link" | "image", usual: SafeHref | null): string | null {
	if (kind === "link") return usual;
	const address = imageAddress(url);
	if (address.kind === "local") return `${IN_POST}${encodeURIComponent(address.path)}`;
	return address.kind === "remote" && usual !== null ? usual : NOWHERE;
}

/** A picture of the post: from the library, or in words where the library lacks it. */
function PostImage(props: MarkdownImageProps) {
	const pictures = useContext(Pictures);
	if (pictures === null || !props.src.startsWith(IN_POST))
		return <NoPicture alt={props.alt} from={webAddress(props.src)} inLink={props.inLink} />;
	const path = decodeURIComponent(props.src.slice(IN_POST.length));
	return <KeptImage {...props} key={`${path} ${pictures.updatedAt}`} path={path} pictures={pictures} />;
}

function KeptImage({
	path,
	pictures: { read, post },
	...props
}: MarkdownImageProps & {
	readonly path: string;
	readonly pictures: { readonly read: Read; readonly post: PostId };
}) {
	const { t } = useMessages(messages);
	const { overlap } = useAction(read);
	const [src, setSrc] = useState<string | null>();
	useEffect(() => {
		let current = true;
		void overlap((ctx) => read.readImage({ post, path }, ctx)).then((result) => {
			// A `data:` address, never a page of its own: an SVG drawn so runs nothing.
			if (current) setSrc(result.kind === "done" ? `data:${result.value.mime};base64,${result.value.base64}` : null);
		});
		return () => {
			current = false;
		};
	}, [read, overlap, post, path]);
	if (src === undefined) return <span className={styles.imageLoading}>{t("imageLoading")}</span>;
	if (src === null) return <NoPicture alt={props.alt} from={undefined} inLink={props.inLink} path={path} />;
	const Picture = markdownComponents.image;
	// The bytes are the library's own, their type read from them on the server. A press opens it large (Elanor's).
	const picture = <Picture {...props} src={src as SafeHref} />;
	if (props.inLink) return picture;
	return (
		<span className={styles.figure}>
			{picture}
			{props.alt === "" || COVER.test(props.alt) ? null : (
				// The picture's own name says it to a screen reader already.
				<span aria-hidden="true" className={styles.caption}>
					{props.alt}
				</span>
			)}
		</span>
	);
}

/** A description that only says the picture is the post's cover: the translation rules write it so. */
const COVER = /(?<!\p{L})(?:ảnh\s+(?:bìa|header|đầu bài)|cover image)(?!\p{L})/iu;

/** A link out of the page, in a new tab, its arrow after it. */
export function OutLink({
	address,
	className,
	label,
	children,
}: {
	readonly address: URL;
	readonly className?: string | undefined;
	/** Its name where its words say too little. */
	readonly label?: string;
	readonly children: ReactNode;
}) {
	return (
		<Link
			aria-label={label}
			className={className ?? styles.outLink}
			href={address.href}
			rel="noreferrer noopener"
			target="_blank"
		>
			{children}
			<OpenInNewIcon />
		</Link>
	);
}

/** A picture the library lacks, in its place: its description, and the original's address where it has one. */
function NoPicture({
	alt,
	from,
	inLink,
	path,
}: {
	readonly alt: string;
	readonly from: URL | undefined;
	readonly inLink: boolean;
	readonly path?: string;
}) {
	const { t } = useMessages(messages);
	return (
		<span className={styles.noImage} data-blogs-no-image="">
			<span>{t("imageMissing")}</span>
			{alt === "" && path === undefined ? null : <span className={styles.facts}>{alt || path}</span>}
			{from === undefined || from.origin === location.origin || inLink ? null : (
				<OutLink address={from}>{t("openOriginalImage")}</OutLink>
			)}
		</span>
	);
}

/** A quote; one opening with 💡 or ⚠️ is a note of the translation, set apart from the author's own quotes. */
function PostQuote({ children }: MarkdownContentProps) {
	const quote = useRef<HTMLQuoteElement>(null);
	const [note, setNote] = useState<"explain" | "warn">();
	// biome-ignore lint/correctness/useExhaustiveDependencies: read again whenever the words are other ones
	useLayoutEffect(() => {
		// By the sign, whatever words follow it.
		const words = quote.current?.textContent?.trimStart() ?? "";
		setNote(words.startsWith("💡") ? "explain" : words.startsWith("⚠") ? "warn" : undefined);
	}, [children]);
	if (note === undefined) return <Blockquote ref={quote}>{children}</Blockquote>;
	return (
		<Blockquote className={styles.note} data-blogs-note={note} ref={quote} role="note">
			{children}
		</Blockquote>
	);
}

/** Each picture stands alone, a column's width wide, its caption under it. */
function PostImages({ children }: MarkdownContentProps) {
	return <span className={styles.figures}>{children}</span>;
}

const COMPONENTS: Partial<MarkdownComponents> = { image: PostImage, images: PostImages, blockquote: PostQuote };
