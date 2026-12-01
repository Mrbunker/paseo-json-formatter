/** Shared spacing for pane headings, action rows and document content. */
export const paneLayout = {
  padding: 16,
  iconSize: 14,
  gap: 8,
  inputPadding: 6,
  textInset: 44,
  contentPaddingY: 4,
  buttonSize: 32,
  buttonGap: 2,
  toolbarHeight: 36,
  editorPaddingY: 4,
  lineNumberPaddingLeft: 2,
} as const;

export const paneButtonGroupStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  flexShrink: 0,
  gap: paneLayout.buttonGap,
  // Align visible trailing icons with the pane inset; hover backgrounds extend into the gutter.
  marginRight: -(paneLayout.buttonSize - paneLayout.iconSize) / 2,
};
