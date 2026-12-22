// The ways into the library from the coding app: an entry in its rail under Search, always there, and a command in ⌘K
// (no key of its own until a person gives it one). The library's own row in the rail is no stand-in: a person's things
// switch hides it.

import { Button } from "@earendil-works/elanor-react";
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	command,
	homePath,
	MenuBookIcon,
	navigate,
	pageHold,
	useCommand,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { LibraryApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { blogsPlugin } from "./plugin.ts";

const OpenLibraryCommand: Command = {
	id: blogsPlugin.id("open"),
	title: messages.message("kindTitle"),
	icon: MenuBookIcon,
};

const open = () => navigate(homePath([], LibraryApp));

function OpenLibraryHold() {
	useCommand(OpenLibraryCommand, open);
	return null;
}

function RailEntry() {
	const { t } = useMessages(messages);
	return (
		<Button data-blogs-open="" hierarchy="tertiary" iconStart={<MenuBookIcon />} onClick={open}>
			{t("kindTitle")}
		</Button>
	);
}

/** Registers both on the page. */
export function shortcuts(self: FacetSelf): void {
	command(self, OpenLibraryCommand);
	pageHold(self, OpenLibraryHold);
	self.contribute(CodingRailSections, [
		{ slot: "header", part: blogsPlugin.id("rail"), order: 4, component: RailEntry },
	]);
}
