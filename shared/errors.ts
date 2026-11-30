export type FormatterErrorCode =
  | "emptyInput" | "inputLimit" | "invalidJson" | "nodeLimit" | "outputLimit"
  | "clipboardNative" | "clipboardUnavailable" | "clipboardDenied" | "unexpected";

/** Store language-neutral errors so existing messages follow live app language changes. */
export class FormatterError extends Error {
  readonly code: FormatterErrorCode;
  readonly detail: string;

  constructor(code: FormatterErrorCode, detail = "") {
    super(detail || code);
    this.name = "FormatterError";
    this.code = code;
    this.detail = detail;
  }
}

export function toFormatterError(cause: unknown): FormatterError {
  return cause instanceof FormatterError ? cause :
    new FormatterError("unexpected", cause instanceof Error ? cause.message : String(cause));
}
