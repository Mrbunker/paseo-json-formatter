# Paseo marketplace submission

Open the [Submit a plugin form](https://github.com/getpaseo/plugins/issues/new?template=submit-plugin.yml).

| Field | Value |
| --- | --- |
| Add a title | JSON Formatter |
| Source | https://github.com/Mrbunker/paseo-json-formatter |
| Categories | Utils |

The current form has no description or image field. The repository manifest includes the English description, Chinese translation, icon and screenshots. `OVERVIEW.md` contains the English listing and `OVERVIEW.zh-CN.md` contains the Chinese listing.

If the reviewer asks for a short introduction or images, this text can be pasted into a comment:

```markdown
JSON Formatter adds a workspace panel for formatting and deeply decoding nested JSON strings, with searchable tree and array table views, node copying, and JSON references for Paseo agents.

Requires Paseo 0.18.1 or later. Formatting runs locally in the client. The attachment picker sends pasted JSON to the connected Paseo daemon for formatting. Ask Agent creates a conversation and adds a JSON reference to its composer; the reference becomes provider prompt context when the user sends a message.

The manifest includes an icon and two interface screenshots. English and Simplified Chinese overviews are included in the repository.

Web demo: https://mrbunker.github.io/paseo-json-formatter/?demo=true

Screenshots show the standalone preview, which shares the plugin's JSON panel and views. Agent creation requires Paseo.

![JSON tree and search](https://raw.githubusercontent.com/Mrbunker/paseo-json-formatter/main/assets/screenshot-tree.png)
![Array table](https://raw.githubusercontent.com/Mrbunker/paseo-json-formatter/main/assets/screenshot-table.png)
```

This file is a draft for the author. It does not submit the form or create an issue.
