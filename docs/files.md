# Import and export

The library reads and writes posts as Markdown folders, so they are never locked in.

## The layout

```text
<folder>/<post>/index.md     the text
<folder>/<post>/images/…     its pictures, linked by relative path
<folder>/<post>/meta.json    title, source_url, source_url_alternate, author, published_at, claude_doc_url, topic,
                             summary, language, translated_at, tags, missing_images; any may be missing
<folder>/<name>.md           a plain post, its pictures beside it
```

`published_at` is the day the original came out. `translated_at` (`YYYY-MM-DD`) is the day you translated it; without it, a
new post gets today. `claude_doc_url` is the address of a copy in Claude's documents, for who keeps one. Other keys aren't
kept.

## Import

**⋯ → Import from a folder** reads a folder of the machine Pi runs on, or one `.md` file. A preview counts the new posts, the
known ones, missing pictures and what can't be read. Nothing is imported before you have seen it.

- **The same post** is one with the same original address, compared without scheme, `www.` and tracking parameters (either
  of two addresses counts); else the same `claude_doc_url`; else the same folder.
- **A known post** is skipped. One that changed is updated only when you tick it, and keeps its tags and read marks.
- **What a file doesn't say** changes nothing: its topic, summary and day stay as the library has them. A post that says no
  language is in the library's.
- **Files are only read,** each only inside its post's folder: `..` and links leading out are refused.
- **A picture** that isn't there, is on the web, isn't a picture or is over 20 MB is listed, with the reason, in the preview,
  the result and the reader.

## Export

**⋯ → Export as Markdown** writes every post back in the same layout, into new folders only: one that is there is left alone
and named in the result.
