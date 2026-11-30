# JSON Formatter - Decode nested JSON strings layer by layer

- Open the panel from the workspace tab menu
- Copy a node's path, value or independent JSON
- Create an agent conversation and add a JSON snapshot to its composer
- Dark theme support and mobile layouts

Try sample data in the [standalone web preview](https://mrbunker.github.io/paseo-json-formatter/?demo=true)

## Data access and limits

Ordinary formatting and searching run in client memory. The clipboard is read when you open a new Paseo tab or press Paste; copy actions write only the selected content to the clipboard. The formatter does not automatically upload JSON or persist the input. Closing the panel discards its input.

Ask Agent reads the current workspace and recent agent configuration and creates a conversation. JSON references are independent snapshots managed by Paseo's composer. When you send a message containing a reference, the JSON is sent to the selected agent provider as prompt context. Conversation storage and provider data handling follow your Paseo and provider configuration. Subsequent edits in the formatter do not change existing references. Clicking an HTTP(S) value opens that website through the client's link interface.
