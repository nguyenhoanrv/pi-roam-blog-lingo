# Agents' tools

What the agents of your sessions can do with the library, and the rules they translate by.

## The tools

Behind code mode, as `tools.hoan__blogs__library__<name>`. A Pi has one library, so none asks which.

| Tool | Does |
| --- | --- |
| `rules` | How to translate a post, into the library's language or `language`, with your notes |
| `list` | Lists posts, the newest translated first; with `query`, searches them; by `tag`, `topic` or `language` |
| `read` | A post whole, as Markdown |
| `save` | Saves a Markdown file with its pictures, or text with files; `exists` for one that is there, unless `replace` |
| `tag` | Adds and removes tags |
| `topics` | The topics in order, with how many posts each has |
| `describe` | Topic, summary, language and dates of many saved posts in one call |

`save` lists each picture it could not keep, with the reason. Agents can't delete, import or export: only people can.

## The translation rules

In short; `rules` answers them whole.

1. Look whether the library has the post.
2. Fetch the original with all its pictures, and count its sections, code blocks and pictures.
3. Translate everything, paragraph by paragraph: never cut, merge or summarise. Code stays as it is.
4. Explain hard ideas in 💡 and ⚠️ notes right after the passage, apart from the author's words.
5. Close with a short summary and the link to the original.
6. Choose a topic, write one factual sentence about the post.
7. Compare the counts, save, and say what is missing.

Your own wishes on voice and terms go in **⋯ → Library settings**.
