/** A translucent theme accent keeps source text and syntax colors readable. */
export function searchHighlightColor(accent: string, fallback: string, opacity = 1 / 3): string {
  const hex = /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.exec(accent);
  if (hex) {
    const value = hex[1].length === 3 ? hex[1].split("").map((part) => part + part).join("") : hex[1].slice(0, 6);
    return `#${value}${Math.round(opacity * 255).toString(16).padStart(2, "0")}`;
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(accent);
  return rgb ? `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${opacity})` : fallback;
}
