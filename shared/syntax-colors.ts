import type { JsonToken } from "./json-view.ts";

type JsonSyntaxColors = Record<JsonToken["kind"], string>;

// Paseo's default GitHub syntax colors. The public PluginTheme does not expose
// colors.syntax or the client's chosen syntax-theme ID. UI chrome stays host-owned.
// Source: https://github.com/getpaseo/paseo/blob/main/packages/highlight/src/colors.ts
const githubLight: JsonSyntaxColors = {
  key: "#0550ae", string: "#0a3069", number: "#0550ae", literal: "#0550ae", punctuation: "#24292f",
};
const githubDark: JsonSyntaxColors = {
  key: "#79c0ff", string: "#a5d6ff", number: "#79c0ff", literal: "#79c0ff", punctuation: "#c9d1d9",
};

function brightness(color: string): number | undefined {
  const hex = /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(color.trim());
  let rgb: number[];
  if (hex) {
    const value = hex[1];
    rgb = value.length < 5 ? value.slice(0, 3).split("").map((part) => parseInt(part + part, 16)) :
      [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
  } else {
    const parts = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(color.trim());
    if (!parts) return undefined;
    rgb = parts.slice(1, 4).map(Number);
  }
  return (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 255;
}

export function jsonSyntaxColors(background: string, foreground: string): JsonSyntaxColors {
  const backgroundBrightness = brightness(background);
  const foregroundBrightness = brightness(foreground);
  const dark = backgroundBrightness === undefined ? (foregroundBrightness ?? 1) > 0.5 :
    foregroundBrightness === undefined ? backgroundBrightness < 0.5 : backgroundBrightness < foregroundBrightness;
  return dark ? githubDark : githubLight;
}
