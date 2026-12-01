# JSON Formatter - Decode nested JSON strings layer by layer

- Open the JSON panel from the workspace tab menu or Actions in the Command Center
- Right-click JSON nodes to copy their paths or values
- Create an agent conversation and add a JSON snapshot as a reference in its composer
- Edit JSON with an agent using natural language, with support for undoing changes
- Support for light and dark themes and mobile layouts

[Online demo](https://mrbunker.github.io/paseo-json-formatter/?demo=true)

## Data access and limits

Ordinary formatting and searching run in client memory. The clipboard is read when you open a new Paseo tab or press Paste; copy actions write only the selected content to the clipboard. The formatter does not automatically upload JSON or persist the input. Closing the panel discards its input.

AI edit in the source toolbar uses Paseo’s metadata-generation model configuration. Clicking Apply submits the JSON and your instructions to a separate background agent session, which is archived after completion or cancellation. Valid responses replace the input; manual changes made while waiting are preserved. The AI operation card remains open after completion and offers Undo to restore the original input, with Cmd+Z / Ctrl+Z to undo and Cmd+Shift+Z / Ctrl+Shift+Z to redo. AI editing is available only in Paseo.

Ask Agent reads the current workspace and recent agent configuration and creates a conversation. JSON references are independent snapshots managed by Paseo's composer. When you send a message containing a reference, the JSON is sent to the selected agent provider as prompt context. Conversation storage and provider data handling follow your Paseo and provider configuration. Subsequent edits in the formatter do not change existing references. Clicking an HTTP(S) value opens that website through the client's link interface.
