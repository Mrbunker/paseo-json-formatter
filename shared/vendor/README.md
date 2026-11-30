# jsonc-parser scanner

Source: https://github.com/microsoft/node-jsonc-parser
Version: jsonc-parser 3.3.1 (npm)
Vendored file: package/lib/esm/impl/scanner.js → jsonc-scanner.js, unchanged.
License: MIT. See LICENSE.jsonc-parser.md.
The declaration file describes the subset of scanner methods used here.

The scanner has no imports or external dependencies. Keeping this ESM module in
shared/ avoids importing an unsupported package directly into Paseo's client runtime.
Only tokenization is reused; JSON validity and deep decoding retain the plugin's
existing behavior.
