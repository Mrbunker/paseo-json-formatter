/** Types for the MIT-licensed jsonc-parser 3.3.1 scanner, vendored alongside this file. */
export interface JsonScanner {
  scan(): number;
  getTokenOffset(): number;
  getTokenLength(): number;
  getTokenStartLine(): number;
  getTokenValue(): string;
}
export function createScanner(text: string, ignoreTrivia?: boolean): JsonScanner;
