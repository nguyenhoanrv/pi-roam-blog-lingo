// The card of the agents' `save` in a session's transcript: the post it saved, with the way to it. A row of its own also
// inside a script (`standalone`), so nobody has to open the agent's steps to find it. It reads the library as the person
// looking does: who may not, sees nothing; a post deleted since says so.
import { Button, FileCard } from "@earendil-works/elanor-react";
import { type FacetSelf, idOf, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { MenuBookIcon, useLinks, useMessages, useThing, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { LibraryKind, LibraryView, SAVE_TOOL } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import { addressKey, originalsOf, shownTitle } from "./own.ts";
import { savedBy } from "./saved-call.ts";
import { topicOf } from "./shelves.ts";

const KIND = { kind: LibraryKind } as const;
const INFO = ["info"] as const;
const READ = ["posts", "topics"] as const;

/** Registers it. */
export function savedCard(self: FacetSelf): void {
	toolCard(self, SAVE_TOOL, {
		describe: () => ({ kind: "file", verb: messages.message("cardSaved") }),
		running: () => ({ kind: "file", verb: messages.message("cardSaving") }),
		summary: (count, place) => ({ message: messages.message("cardSaves", count, place), count }),
		standalone: true,
		item: SavedPost,
	});
}

export function SavedPost({ call }: { readonly call: ItemCall }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const things = useThings(PI_WORKSPACE, KIND);
	const workspace = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const library =
		things.kind === "ready"
			? things.rows.map((row) => idOf(LibraryKind, row)).find((id) => id !== undefined)
			: undefined;
	const hold = useThing(LibraryKind, PI_WORKSPACE, library, READ);
	if (hold.kind !== "ready" || workspace === undefined || library === undefined) return null;
	const { posts, topics } = hold.held.data;
	const saved = savedBy(call);
	const row =
		saved.post === undefined
			? posts.rows.find((one) => saved.address !== "" && originalsOf(one).includes(addressKey(saved.address)))
			: posts.rows.find(({ post }) => post === saved.post);
	if (row === undefined)
		return saved.post === undefined ? null : (
			<FileCard.Root className={styles.savedCard} data-blogs-saved="">
				<FileCard.Icon>
					<MenuBookIcon />
				</FileCard.Icon>
				<FileCard.Title>{shownTitle(saved.title) || t("savedGone")}</FileCard.Title>
				<FileCard.Description>{t("postGone")}</FileCard.Description>
			</FileCard.Root>
		);
	const target = { kind: "thing", workspace, thing: library } as const;
	const piece = [row.post];
	// Within the app the session is in (Coding's rail stays beside it); a session shown in none takes the post's piece
	// only by the view's own name.
	const inApp = links.href(target, { kind: "piece", piece }).includes(row.post);
	const open = () => links.open(target, inApp ? { kind: "piece", piece } : { kind: "view", view: LibraryView, piece });
	const title = shownTitle(row.title);
	if (saved.status === "exists")
		return (
			<p className={styles.savedThere} data-blogs-saved={row.post}>
				{t("therePost")}{" "}
				<button className={styles.textLink} dir="auto" onClick={open} type="button">
					{title}
				</button>
			</p>
		);
	const topic = topicOf(row, topics.rows);
	return (
		<FileCard.Root className={styles.savedCard} data-blogs-saved={row.post}>
			<FileCard.Icon>
				<MenuBookIcon />
			</FileCard.Icon>
			<FileCard.Title render={<button dir="auto" onClick={open} type="button" />}>{title}</FileCard.Title>
			<FileCard.Description className={styles.savedDone}>
				{[t(saved.status === "updated" ? "updatedPost" : "savedPost"), topic?.name ?? ""]
					.filter((words) => words !== "")
					.join(" · ")}
			</FileCard.Description>
			<FileCard.Actions>
				<Button density="compact" hierarchy="secondary" onClick={open}>
					{t("openPost")}
				</Button>
			</FileCard.Actions>
		</FileCard.Root>
	);
}
