# Changes

## [0.6.2]

### Fixed

- Installs on a machine without `npm`, where it failed with "installing its dependencies failed". The plugin has no
  dependencies; the development files that made Pi look for some are in `dev/` now.

## [0.6.1]

### Fixed

- The post's text keeps clear of the chat beside it.

### Changed

- A README for people new to the plugin, in English and Vietnamese, with the details in `docs/`. MIT licence.

## [0.6.0]

### Added

- In a session that saved a post, a card with its title, its topic and **Open post**, which opens it in the reader. It says
  so when the post was replaced or has been deleted since; only people who may read the library see it.
- The day a post was translated: today for a new one, kept when it is saved anew. `translated_at` in `save`, `describe`,
  `list`, `read` and `meta.json`, in and out. A post from before has the day it was saved.

### Changed

- **Date** is **Date translated**: the months, the lists' dates and what is newest under a topic follow the day a post was
  translated. The reader says both days.
- The folder an export suggests is `~/Documents/blogs-export`.

## [0.5.0]

### Added

- Posts in any language. A translation is asked for in the library's language or any other, and one original may be kept
  in each: the reader leads from one to the other, and lists say a post's language where there is more than one.
- The model for a translation, and its thinking level, chosen from the models a new session gets there; the last choice is
  remembered for each person.
- Library settings: the language to translate into, and notes for the agents on voice and terms.
- The plugin in English and Vietnamese, by each person's own choice, in the library's ⋯ menu or their preferences. The
  rest of Pi doesn't change. A library from before 0.5.0 goes on in Vietnamese.
- Search in every script: marks left out, words found in Chinese, Japanese and Thai. Text runs right to left where it does.
- Agents: `language` in `save`, `describe`, `list` and `rules`; `meta.json` carries it.

### Changed

- The translation rules are for the language asked, with the library's notes; a post already in it is saved with notes, not
  translated. A new title is the original's alone.
- A chat answers in the language you write in, else in the post's.
- Exported folders keep letters of any script in their names.

## [0.4.0]

### Changed

- The reader, made for long reading: larger type and more open lines, quieter colours, a header that says each fact once,
  pictures as wide as the text with a caption, notes without a stripe.
- The lines a post's text opens with that only repeat its author, date, reading time and source aren't drawn. The text
  itself is as it was.
- The post's topic, tags, Claude Doc link and removal are behind ⋯ in the reader's bar; the read mark is a toggle there.
- The bar at a selected passage is small and dark (light on dark), stands over the middle of the passage, and copies too.

### Added

- Contents of a post with four parts or more, following the reader.
- At a post's end, the next unread one of its topic.
- A press on the topic over a title opens that topic.

## [0.3.1]

### Fixed

- The library's entry in Coding's sidebar is back: its own row there is hidden while the sidebar shows no things.

## [0.3.0]

### Added

- Topics: a section for each on the front page, large ones first, small ones side by side, and a list to pick from; order,
  rename, merge and remove them. A post's topic is changed from its ⋯ menu or in the reader.
- A one-line summary, the minutes a post takes, and its first picture as a small cover.
- Posts by month of publishing.
- Agent tools `topics` and `describe`; `save` takes `topic` and `summary`, and the translation rules choose both.
- `meta.json` carries `topic` and `summary`, in and out.

### Changed

- Import and export are behind ⋯; the tag filter stands on a picked topic's page.
- The search reads topics and summaries too.

### Removed

- The extra entry in Coding's sidebar: the library's own row is there.

## [0.2.1]

### Changed

- Chats about posts live in one place of their own, **Chat blog**, instead of a row each in Coding's sidebar. A chat made
  before moves in, its history with it, when you next open it; one you may not move stays where it is and works on.

## [0.2.0]

### Added

- A chat beside a post: select a passage to have it explained (**Giải thích**) or to ask about it (**Hỏi về đoạn này**),
  or open it with **Trò chuyện**. One chat per person and post, in a session of your own.

### Changed

- The translation rules for X: pictures, their places and GIFs come from a browser, never from a scrape alone.

## [0.1.0]

### Added

- The library: a list with search (diacritics optional), filters by tag and unread, and a reader.
- Import from a folder or one Markdown file, with a preview; export back to Markdown folders.
- Agent tools to list, search, read, save and tag posts, and the rules to translate one.
- New translation: a pasted link starts a session in the person's name.
- An entry in Coding's sidebar and a command in ⌘K open the library.
