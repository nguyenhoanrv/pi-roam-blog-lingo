# Using the blog library

Every part of the library, from the front page to the chat beside a post.

## The front page

![Posts under their topics, the newest with a large cover](images/front-page.png)

- **Topic:** each topic has a section: a post with its picture large, up to four more beside it, and **See all** for the
  rest. Topics of one or two posts share rows. The largest topics come first until you order them yourself; posts under no
  topic stand last. Pick a topic to see all its posts with their summaries, and filter them by tag.
- **Date translated:** the same posts by the month they were translated, the newest first. Which arrangement you chose is
  kept on this device.
- **Search:** titles, summaries and text. **Unread** hides what you marked as read; the mark is yours alone.
- **⋯ on a post:** change its topic, or mark it as read.
- **⋯ → Arrange topics:** order, rename, merge, delete and add topics. A deleted topic's posts stay, under none. Names that
  differ only in case or accents are one topic.

## Translate a post

![The sheet: link, language, topic and model](images/translate.png)

- **Language** starts with the library's own; any other can be chosen.
- **Topic:** one of yours, or **Let the agent choose**. It takes the topic that fits, or makes one.
- **Model:** the models a new session in your Pi can use, with the thinking level where a model has one. The sheet starts
  with the one you used last, on every device.
- **Start** opens a session with the request. **Copy request** gives you the same words for any other agent of this Pi.

The agent follows [the translation rules](agents.md#the-translation-rules). When it saves, a card in the session leads to
the post, in any session that saves one:

![The session, with the card of the saved post](images/saved.png)

## The reader

- Under the title stand the author, the days it was translated and published, the minutes it takes, and a link to the
  original. Another translation of the same original is one press away.
- 💡 notes explain and ⚠️ notes warn: they are the agent's words, not the author's. A press opens a picture large.
- A post with four parts or more has its contents beside the text, or behind a button where there is no room.
- Lines at the start of a text that only repeat those facts aren't drawn. They stay in what is stored, searched, exported
  and read by agents.
- The bar has the chat, your read mark, and **⋯** for the topic, the tags and deleting the post. At the end stands the next
  unread post of the topic.

## Ask about a passage

![A passage selected, with Explain, Ask AI and Copy above it, in dark](images/selection-dark.png)

- **Explain** sends the passage at once. **Ask AI** puts it in the message as a quote, for your own question. **Copy**
  copies it. A passage is cut at 4,000 characters, and says so.
- The chat opens beside the post; drag its edge to resize it. On a phone, or in a narrow pane, it is a sheet.
- You have one chat per post, a private session of yours. All of them live in one private place, **Blog chats**, which lists
  them by post. Rename it as you like; a chat you move out stays out. Archive or delete a chat, and the next question starts
  a new one.

## Languages

- **A post's language** is a BCP 47 tag, such as `vi`, `ja` or `pt-BR`.
- **The library's language** is what it translates into unless you say otherwise: **⋯ → Library settings**, beside the notes
  for the agents.
- **The plugin's own texts** are in English and Vietnamese. Each person chooses in **⋯ → Display language** or in their
  preferences; without a choice they follow Pi where the plugin has its language, else English. The library's name is one
  for all: rename it like any thing in Pi.
- **Search** needs no accents or vowel points for Latin, Greek, Cyrillic, Arabic and Hebrew. It keeps marks that make another
  letter, such as a kana's or a Thai vowel. It finds Chinese, Japanese and Thai without spaces, by the words Unicode's rules
  find in what you type. It doesn't know word forms (a plural finds no singular), synonyms, or simplified against
  traditional characters.
- **Reading minutes** count words, and signs for Chinese, Japanese, Thai, Lao, Khmer and Burmese.
