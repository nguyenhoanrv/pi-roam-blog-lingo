// The topics to pick from, each with its count: a column beside the posts where the pane is wide, a row that scrolls
// sideways above them where it is narrow (the stylesheet's, by the pane).
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import styles from "./library.module.css";
import { messages } from "./messages.ts";
import type { Picked } from "./shelves.ts";

type NavEntry = { readonly picked: Picked | null; readonly name: string; readonly count: number };

export function TopicNav({
	entries,
	picked,
	onPick,
}: {
	readonly entries: readonly NavEntry[];
	readonly picked: Picked | null;
	readonly onPick: (picked: Picked | null) => void;
}) {
	const { t } = useMessages(messages);
	const list = useRef<HTMLUListElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the one picked comes into the row's sight
	useEffect(() => {
		const row = list.current;
		const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (row == null || on == null || row.scrollWidth <= row.clientWidth) return;
		row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
	}, [picked]);
	return (
		<nav aria-label={t("topics")} className={styles.nav}>
			<ul ref={list}>
				{entries.map((entry) => (
					<li key={entry.picked ?? "all"}>
						<button
							aria-pressed={entry.picked === picked}
							className={styles.navEntry}
							data-blogs-topic-pick={entry.picked ?? "all"}
							onClick={() => onPick(entry.picked)}
							type="button"
						>
							<span>{entry.name}</span>
							<span className={styles.navCount}>{entry.count}</span>
						</button>
					</li>
				))}
			</ul>
		</nav>
	);
}
