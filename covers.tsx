// A post's cover: its first picture, small. The library keeps the small one (`readCover`); where there is none yet the
// page reads the picture itself once, draws it small on a canvas and, where the reader may write, hands it over, so
// nobody loads the original for the list again. Asked only as it comes near the screen, its box there from the start.
import { type Access, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import { COVER_BASE64_MAX, type LibraryKind, type PostRow } from "./contract.ts";
import styles from "./library.module.css";

type Read = Access<typeof LibraryKind.contract, "read">;
type Write = Access<typeof LibraryKind.contract, "write">;

/** A cover's size in pixels: sharp over a phone's width, and small enough for a list of rows. */
const WIDTH = 720;
const HEIGHT = 405;
/** Tried in turn, until the picture is as light as a cover should be. */
const TRIES = [
	{ size: 1, quality: 0.72 },
	{ size: 1, quality: 0.5 },
	{ size: 0.6, quality: 0.6 },
	{ size: 0.6, quality: 0.3 },
];

/** How near a cover must be to the screen to be asked for. */
const NEAR = "400px";

/** The covers this page has, by post and version, as `data:` addresses (`null`: none can be drawn); the oldest go first. */
const known = new Map<string, string | null>();
const KNOWN_MAX = 300;

function keep(key: string, src: string | null) {
	known.delete(key);
	known.set(key, src);
	if (known.size > KNOWN_MAX) known.delete(known.keys().next().value!);
}

/** The originals being drawn small, one after another: each may be many megabytes. */
let drawing: Promise<unknown> = Promise.resolve();

/** The cover of `row`, which has one (`row.cover`). */
export function Cover(props: { readonly row: PostRow; readonly read: Read; readonly write: Write | undefined }) {
	return <OneCover {...props} key={`${props.row.post} ${props.row.updatedAt}`} />;
}

function OneCover({
	row,
	read,
	write,
}: {
	readonly row: PostRow;
	readonly read: Read;
	readonly write: Write | undefined;
}) {
	const key = `${row.post} ${row.updatedAt}`;
	const box = useRef<HTMLSpanElement>(null);
	const { overlap } = useAction(read);
	const [src, setSrc] = useState(() => known.get(key));
	const { post, updatedAt } = row;
	useEffect(() => {
		if (known.has(key) || box.current === null) return;
		let current = true;
		const show = (found: string | null) => {
			keep(key, found);
			if (current) setSrc(found);
		};
		const ask = async () => {
			const answer = await overlap((ctx) => read.readCover({ post }, ctx));
			if (!current || answer.kind !== "done") return;
			const { cover, from } = answer.value;
			if (cover !== null) return show(`data:${cover.mime};base64,${cover.base64}`);
			if (from === null) return show(null);
			drawing = drawing.then(async () => {
				if (!current) return;
				const image = await overlap((ctx) => read.readImage({ post, path: from }, ctx));
				if (image.kind !== "done") return;
				const small = await drawnSmall(`data:${image.value.mime};base64,${image.value.base64}`);
				show(small === null ? null : `data:${small.mime};base64,${small.base64}`);
				// Not kept (a refusal, the post saved anew meanwhile): the next page draws it again.
				if (write !== undefined && answer.value.updatedAt === updatedAt)
					await overlap((ctx) => write.keepCover({ post, updatedAt, cover: small }, ctx));
			});
		};
		if (typeof IntersectionObserver === "undefined") {
			void ask();
			return () => {
				current = false;
			};
		}
		const near = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				near.disconnect();
				void ask();
			},
			{ rootMargin: NEAR },
		);
		near.observe(box.current);
		return () => {
			current = false;
			near.disconnect();
		};
	}, [key, post, updatedAt, read, write, overlap]);
	if (src === null) return null;
	return (
		<span className={styles.cover} data-blogs-cover={src === undefined ? "loading" : "shown"} ref={box}>
			{src === undefined ? null : <img alt="" decoding="async" src={src} />}
		</span>
	);
}

/** The picture at `src` cut to a cover's shape and drawn small; `null` where the browser can't draw it. */
async function drawnSmall(src: string): Promise<{ readonly mime: string; readonly base64: string } | null> {
	const image = new Image();
	image.src = src;
	try {
		await image.decode();
	} catch {
		return null;
	}
	// An SVG may say no size of its own.
	const [width, height] = [image.naturalWidth || WIDTH, image.naturalHeight || HEIGHT];
	const scale = Math.max(WIDTH / width, HEIGHT / height);
	// Never drawn larger than it is, but an SVG, which stays sharp.
	const whole = src.startsWith("data:image/svg") ? 1 : Math.min(1, 1 / scale);
	const canvas = document.createElement("canvas");
	for (const { size, quality } of TRIES) {
		const shrink = whole * size;
		canvas.width = Math.max(1, Math.round(WIDTH * shrink));
		canvas.height = Math.max(1, Math.round(HEIGHT * shrink));
		const paint = canvas.getContext("2d");
		if (paint === null) return null;
		// Diagrams with a clear background are drawn for white paper.
		paint.fillStyle = "#fff";
		paint.fillRect(0, 0, canvas.width, canvas.height);
		paint.imageSmoothingQuality = "high";
		const [wide, high] = [width * scale * shrink, height * scale * shrink];
		paint.drawImage(image, (canvas.width - wide) / 2, (canvas.height - high) / 2, wide, high);
		// A browser that writes no WebP answers a PNG: JPEG then.
		let url = canvas.toDataURL("image/webp", quality);
		if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", quality);
		const [head, base64] = url.split(";base64,");
		if (base64 !== undefined && base64.length <= COVER_BASE64_MAX) return { mime: head!.slice(5), base64 };
	}
	return null;
}
