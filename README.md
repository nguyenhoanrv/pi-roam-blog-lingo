# Blog library

Paste a link to a technical blog post, get it back whole in your language, and ask AI about any line while you read. A
plugin for [Pi Roam](https://github.com/earendil-works/pi).

[Tiếng Việt](README.vi.md)

https://github.com/user-attachments/assets/0e40c086-f13b-4380-bd17-fa4757a1bf30

The 38-second demo is in Vietnamese; its post is a sample. Music: Sascha Ende, [ende.app](https://ende.app)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), edited.

![A translated post in the reader, a chat beside it explaining the passage that was selected](docs/images/reader-chat.png)

- **Translate:** Pi's agent translates every paragraph, keeps the pictures and the code, and explains the hard parts where
  they stand. You choose the language, the topic and the model.
- **Keep:** your posts by topic or by the date they were translated, with covers, summaries, tags, and a search that needs
  no accents.
- **Ask:** select a passage and press **Explain** or **Ask AI**. The chat opens beside the post and remembers it.

This is a community plugin. It isn't made or endorsed by Earendil, who make Pi Roam.

## Install

You need Pi Roam 1.10.0 or later in version 1 (tested with 1.10.0 and 1.11.0) and a model your Pi can use.

As the owner of your Pi, open **Settings → Plugins → Add plugin** and paste:

```text
git:github.com/nguyenhoanrv/pi-roam-blog-lingo
```

Or, where the `pi-roam` command is at hand, with your Pi running:

```sh
pi-roam plugin install git:github.com/nguyenhoanrv/pi-roam-blog-lingo
```

Pi shows what it found and asks before it installs. A plugin's server code runs on your Pi's machine with access to all of
that Pi's data, so install only what you trust. Every file here is readable source; nothing is built or bundled.

**Before you update:** take a backup of your Pi. A new version may change how posts are stored, and an older version can't
open the library after that.

## Start

1. Open **Blog library** in Coding's sidebar, with ⌘K, or from Home.
2. Press **Translate a post**, paste a link, and choose the language and the model. Pi starts a session in your name.
3. When it is done, press **Open post** on the card in that session.
4. Select a passage you don't understand and press **Explain**.

Do you have translated posts as Markdown already? **⋯ → Import from a folder** shows what it found before it imports
anything.

**⋯ → Library settings** holds notes for the agents: the voice you like, how to address the reader, terms to leave as they
are. They read them before each translation.

More in the [guide](docs/guide.md), with pictures.

## Languages

- **Posts:** any language, also right to left. One original can be kept once in each. How good a translation is depends on
  the model you choose.
- **The plugin's own texts:** English and Vietnamese, each person's own choice.
- **Search:** no accents needed. It finds Chinese, Japanese and Thai without spaces. It doesn't know word forms or synonyms.

## What it can reach

- **Network:** the plugin itself makes no request. Pi's agent fetches the post with the tools you gave it. The post, and
  what you ask about it, go to the model you choose.
- **Files:** only the folder you import from or export to, and the files an agent names when it saves a post. Imported
  files are never changed, and an export never writes over a folder that is there.
- **Your data:** posts and pictures live in your Pi's own store and in its backups.

Who may read, save, import and delete follows Pi's roles: see [access and data](docs/access.md).

## Other people's posts

Translating someone's post doesn't make it yours. Copyright, and what you do with a translation, are your responsibility.
Use it for your own reading, keep the link to the original (the reader shows it on every post that has one), and ask the
author before you republish anything.

## For agents

The agents of your sessions can use the library too: list, search, read, save, tag and sort posts, and read the rules for a
good translation. Ask one “what do my posts say about queues?”. The tools are in [agents' tools](docs/agents.md); their
names begin with `hoan__blogs__library__`, because the plugin's own name is `hoan.blogs`: a name Pi keeps your data under,
so it stays whatever the repository is called.

## Develop

[How to run the checks and tests](docs/develop.md) · [Changes](CHANGELOG.md) · [MIT licence](LICENSE)
