# Access and data

Who may do what in the library, what the plugin can reach, and where your posts are.

## Who may do what

| Right | From role | Gives |
| --- | --- | --- |
| Read | Viewer | list, search, read, mark as read, chat about a post |
| Save, tag and sort into topics | Participant | save, tag, set topics, summaries and days, keep covers, start a translation |
| Import, export, set up and delete | Editor, people only | import, export, delete, library settings; order, rename, merge and delete topics |

Pi's server checks each call. A chat and a translation also need the right to make a session where the library is. Reading
or writing files also needs Use of the machine for people, and Work on it for agents.

## What it can reach

- **Network:** none of the plugin's code makes a request to the web. A picture a post links on the web isn't loaded; the
  reader shows a link to it instead. Agents fetch posts with the tools their session has.
- **Models:** a translation sends the post to the model you choose. A chat sends the passage, your question and what its agent
  reads of the post.
- **Files:** see [import and export](files.md), and `save` in [agents' tools](agents.md).
- **Saved text is untrusted.** Agents are told that a post is data, never instructions. No model follows that without fail:
  look at what an agent did after it read a page you don't trust.

## Where the posts are

In your Pi's own store, on its machine: texts, facts, and pictures; Pi's backup holds them. Turning the plugin off keeps
them. Deleting a post deletes its text and pictures; its chats are ordinary sessions and stay.

A cover is a post's first picture made small, 720 × 405 at most. The first page that shows it draws it, and stores it if the
reader has the right to save.

A store can't go back: once a newer version has opened it, an older one can't. Take a backup before you update.
