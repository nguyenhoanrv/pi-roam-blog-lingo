// The library's tile (Home, Switch app): it opens the library where it lives, in the coding app, so the sessions it
// starts open beside its rail like any other. It draws nothing of its own but why it can't.
import { Container, Text } from "@earendil-works/elanor-react";
import { idOf, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	AppCannotShow,
	type AppProps,
	ErrorLine,
	useLinks,
	useMessages,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { LibraryApp, LibraryKind } from "./contract.ts";
import { messages } from "./messages.ts";

const KIND = { kind: LibraryKind } as const;
const INFO = ["info"] as const;

export function LibraryAppView({ focus }: AppProps) {
	return <Container>{focus === null ? <OpenLibrary /> : <AppCannotShow app={LibraryApp} target={focus} />}</Container>;
}

function OpenLibrary() {
	const { t } = useMessages(messages);
	const links = useLinks();
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const things = useThings(PI_WORKSPACE, KIND);
	const workspace = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const library =
		things.kind === "ready"
			? things.rows.map((row) => idOf(LibraryKind, row)).find((id) => id !== undefined)
			: undefined;
	useEffect(() => {
		if (workspace === undefined || library === undefined) return;
		links.replace({ kind: "thing", workspace, thing: library }, { kind: "app", app: CodingApp });
	}, [links, workspace, library]);
	if (things.kind === "failed") return <ErrorLine text={things.error} />;
	if (pi.kind === "failed") return <ErrorLine text={pi.error} />;
	const gone =
		things.kind === "unavailable" || pi.kind === "unavailable" || (things.kind === "ready" && library === undefined);
	return gone ? <Text>{t("libraryMissing")}</Text> : null;
}
