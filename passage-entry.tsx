// A request to explain a passage in the chat's transcript, the body of the person's message: what they asked, the
// passage, and where it stands in the post.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { Passage } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";

export function PassageBody({ entry }: EntryRendererProps<Passage>) {
	const { t } = useMessages(messages);
	const { text, heading, cut, code } = entry.data;
	const notes = [heading === "" ? "" : t("inSection", heading), cut ? t("passageCut") : ""].filter(
		(note) => note !== "",
	);
	return (
		<div className={styles.asked} data-blogs-passage="">
			<span>{t("explained")}</span>
			<blockquote className={styles.askedPassage} data-code={code ? "" : undefined}>
				{text}
			</blockquote>
			{notes.length === 0 ? null : <span className={styles.facts}>{notes.join(" · ")}</span>}
		</div>
	);
}
