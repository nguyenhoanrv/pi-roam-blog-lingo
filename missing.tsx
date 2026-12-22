// The pictures the library lacks of a post, each with why: over the reader's text, and in the import.
import { Notice } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Missing } from "./contract.ts";
import styles from "./library.module.css";
import { messages } from "./messages.ts";

/** The pictures the library lacks of a post, each with why. */
export function MissingNotice({ missing }: { readonly missing: readonly Missing[] }) {
	const { t } = useMessages(messages);
	return (
		<Notice.Root live={false} semantic="warning">
			<Notice.Icon />
			<Notice.Trigger>{t("missingTitle", missing.length)}</Notice.Trigger>
			<Notice.Detail>
				<MissingList missing={missing} />
			</Notice.Detail>
		</Notice.Root>
	);
}

/** Missing pictures by address, each with why. */
export function MissingList({ missing }: { readonly missing: readonly Missing[] }) {
	const { t } = useMessages(messages);
	return (
		<ul className={styles.missing}>
			{missing.map(({ path, why }) => (
				<li key={path}>
					<code>{path}</code> ({t(WHY[why])})
				</li>
			))}
		</ul>
	);
}

const WHY = {
	notFound: "whyNotFound",
	outside: "whyOutside",
	remote: "whyRemote",
	notImage: "whyNotImage",
	tooLarge: "whyTooLarge",
	unreadable: "whyUnreadable",
	html: "whyHtml",
	declared: "whyDeclared",
} as const;
