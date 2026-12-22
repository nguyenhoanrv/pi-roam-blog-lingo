// A chats place opened: its chats, the last used first, each a link to its session.
import { Heading, Link } from "@earendil-works/elanor-react";
import { useLinks, useMessages, type WorkspaceViewProps } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo } from "react";
import { Empty } from "./empty.tsx";
import { TEXTS } from "./languages.ts";
import styles from "./library.module.css";
import { messages, textsIn } from "./messages.ts";

export const CHILDREN = ["children"] as const;

export function ChatsScreen({ held }: WorkspaceViewProps<typeof CHILDREN>) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { rows } = held.data.children;
	const chats = useMemo(
		() =>
			rows
				.flatMap((row) => (row.presence.kind === "present" ? [{ row, at: row.presence.touchedAt }] : []))
				.sort((a, b) => b.at - a.at),
		[rows],
	);
	return (
		<div className={styles.view} data-blogs-chats="">
			<Heading className={styles.title} level={2} size={4}>
				{t("chatsPlace")}
			</Heading>
			{chats.length === 0 ? (
				<Empty text={t("chatsEmptyText")} title={t("chatsEmpty")} />
			) : (
				<ul className={styles.list}>
					{chats.map(({ row, at }) => (
						<li className={styles.chatRow} key={row.workspace}>
							<Link href={links.href({ kind: "workspace", workspace: row.workspace })}>
								{shownChat(row.name)}
							</Link>
							<span className={styles.facts}>
								<TimeAgo at={at} />
							</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/** What the plugin begins a chat's name with, in each language it names one in. */
const STARTS = TEXTS.map((texts) => textsIn(texts).chatName(""));

/** A chat's name without that start: the post's title alone; a renamed one's as it is. */
function shownChat(name: string): string {
	const start = STARTS.find((one) => name.startsWith(one) && name.length > one.length);
	return start === undefined ? name : name.slice(start.length);
}
