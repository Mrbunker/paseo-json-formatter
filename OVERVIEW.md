# JSON Formatter

Format JSON and decode JSON strings nested inside objects and arrays in a workspace panel. Open the panel from the workspace tab menu, paste JSON or read the clipboard, and see the original input alongside the formatted result. Newly opened Paseo tabs try to import valid JSON from the clipboard once; existing tabs and manual edits are not overwritten.

The formatter repeatedly decodes encoded JSON documents. Ordinary text and malformed inner JSON strings remain unchanged. Number, boolean and null strings are preserved by default, with an option to decode them too.

- Syntax highlighting, line numbers, node folding, expand/collapse all, and 2- or 4-space indentation.
- Search in the original text or in formatted keys and values, with match counts and navigation that reveals folded matches.
- Root and nested array tables with flattened object columns, resizable column widths and full cell details.
- Copy the complete result or a node's JSONPath, value or independent JSON. Open HTTP(S) links from values.
- Create an agent conversation with a JSON snapshot attached to its composer, or add a JSON reference through Paseo's attachment picker.
- English and Simplified Chinese, Paseo theme colors, and a stacked layout on compact screens.

## Setup

Requires Paseo 0.18.1 or later on both the client and connected daemon, with plugins enabled. Formatting does not need a separate account, API key or additional software. Clipboard reading depends on client permissions and a secure browser context; system paste remains available. Touch devices can use system paste and long-press node actions.

Ask Agent requires an available agent provider. It creates a conversation in the same workspace, using the most recently used conversation's provider and available settings, or an available provider when there is no existing conversation. It attaches the formatted JSON and opens the composer so you can enter a question. It does not send the question automatically.

[Try the standalone web preview](https://mrbunker.github.io/paseo-json-formatter/?demo=true) with sample data. The preview shares the formatter and views; agent conversation creation and JSON references require Paseo. Listing screenshots show this standalone preview.

## Data access and limits

Ordinary formatting and searching run in client memory. Clipboard access occurs on a new Paseo tab or when you press Paste; copy actions write only the selected content. The formatter does not automatically upload JSON or persist the input. Closing the panel discards its input.

The attachment picker sends the pasted JSON to your connected Paseo daemon for formatting. Ask Agent reads the current workspace and recent agent configuration and creates a conversation. JSON references are independent snapshots handled by Paseo's composer. When you send a message containing a reference, the JSON becomes prompt context for the selected agent provider; conversation storage and provider data handling follow your Paseo and provider configuration. Editing the formatter afterwards does not change an existing reference. Opening an HTTP(S) value navigates to that website through the client's link interface.

Input is limited to 2 million characters, processing to 200,000 nodes including decoding layers, and output to 8 million characters. Invalid outer JSON or exceeded limits produce an error without a partial result. Numbers use JavaScript JSON precision; represent integers outside the safe integer range as strings when exact digits matter.
