// The library on the page: its kind's title, icon and one view, its tile, the ways into it, its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, ForumIcon, MenuBookIcon, pageHold, thingPage, workspacePage } from "@earendil-works/pi-roam/v1/web";
import { preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { CHILDREN, ChatsScreen } from "./chats-view.tsx";
import {
	ChatsPlace,
	ChatsView,
	LibraryApp,
	LibraryKind,
	LibraryView,
	PassageEntry,
	ReadingLanguage,
} from "./contract.ts";
import { LibraryAppView } from "./library-app.tsx";
import { LibraryRoute } from "./library-route.ts";
import { LIBRARY_READ, LibraryScreen } from "./library-view.tsx";
import { messages } from "./messages.ts";
import { PassageBody } from "./passage-entry.tsx";
import { savedCard } from "./saved-card.tsx";
import { TextsPicker } from "./settings-sheet.tsx";
import { shortcuts } from "./shortcut.tsx";
import { followTexts, PiLanguageHold } from "./texts-language.ts";

export default defineFacet((host, self) => {
	thingPage(self, LibraryKind, {
		title: messages.message("kindTitle"),
		icon: MenuBookIcon,
		views: [
			{
				id: LibraryView,
				title: messages.message("view"),
				area: "main",
				component: LibraryScreen,
				route: LibraryRoute,
				read: LIBRARY_READ,
			},
		],
	});
	appView(self, {
		id: LibraryApp,
		title: messages.message("kindTitle"),
		icon: MenuBookIcon,
		component: LibraryAppView,
	});
	workspacePage(self, ChatsPlace, {
		title: messages.message("chatsPlace"),
		icon: ForumIcon,
		views: [{ id: ChatsView, title: messages.message("chat"), component: ChatsScreen, read: CHILDREN }],
	});
	entryRenderer(self, PassageEntry, PassageBody);
	savedCard(self);
	shortcuts(self);
	self.contribute(Translations, messages.translations);
	followTexts(host);
	pageHold(self, PiLanguageHold);
	preferenceView(self, {
		preference: ReadingLanguage,
		title: messages.message("textsLanguage"),
		group: messages.message("textsGroup"),
		description: messages.message("textsLanguageHint"),
		component: TextsPicker,
	});
});
