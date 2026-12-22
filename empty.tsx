// A view with nothing to show: why, and what to do.
import { EmptyState, Text } from "@earendil-works/elanor-react";
import { MenuBookIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import styles from "./library.module.css";

export function Empty({
	title,
	text,
	children,
}: {
	readonly title: string;
	readonly text: string;
	readonly children?: ReactNode;
}) {
	return (
		<EmptyState.Root className={styles.empty}>
			<EmptyState.Illustration>
				<MenuBookIcon />
			</EmptyState.Illustration>
			<EmptyState.Body>
				<EmptyState.Copy>
					<EmptyState.Title level={3}>{title}</EmptyState.Title>
					<Text>{text}</Text>
				</EmptyState.Copy>
				{children}
			</EmptyState.Body>
		</EmptyState.Root>
	);
}
