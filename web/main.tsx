import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { Braces, CodeXml } from "lucide-react";
import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { JsonPanel } from "../client/json-panel";
import { ToolbarButton } from "../client/toolbar-button";
import { LocaleProvider } from "./runtime";
import { ToastProvider } from "./ui";
import { themes } from "./theme";
import { LanguagePicker } from "./language-picker";
import { DEMO_JSON, demoEnabled } from "./demo-json";
import { createToastApi, type ToastNotice } from "./toast";
import "./style.css";

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
function App() {
  const [initialSource] = useState(() => demoEnabled(new URLSearchParams(window.location.search).get("demo")) ? DEMO_JSON : "");
  const compact = useMedia("(max-width: 760px)");
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const [darkOverride, setDarkOverride] = useState<boolean | null>(null);
  const dark = darkOverride ?? systemDark;
  const [locale, setLocale] = useState(() => navigator.language.startsWith("zh") ? "zh-CN" : "en");
  const zh = locale === "zh-CN";
  const theme = dark ? themes.dark : themes.light;
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.colors.surface0);
    for (const [property, value] of Object.entries({ surface: theme.colors.surface0, raised: theme.colors.surface1,
      hover: theme.colors.surface2, fg: theme.colors.foreground, muted: theme.colors.foregroundMuted,
      border: theme.colors.border, accent: theme.colors.accent })) {
      document.documentElement.style.setProperty(`--${property}`, value);
    }
    document.title = `${zh ? "JSON 格式化" : "JSON formatter"} · Paseo`;
  }, [locale, dark, zh, theme]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.durationMs);
    return () => clearTimeout(timer);
  }, [notice]);
  const toast = useMemo(() => createToastApi(setNotice), []);
  const tab = useMemo<PluginWorkspacePanelProps["tab"]>(() => ({
    // Browser clipboard access starts with the user's Paste action.
    state: { clipboardReadAttempted: true }, setState() {}, setModified() {},
  }), []);
  return <LocaleProvider locale={locale}><ToastProvider value={toast}>
    <header className="page-header">
      <div className="brand"><Braces size={14} /><h1>{zh ? "JSON 格式化" : "JSON formatter"}</h1></div>
      <nav aria-label={zh ? "页面设置" : "Page settings"}>
        <LanguagePicker locale={locale} onChange={setLocale} />
        <ToolbarButton theme={theme} compact={false} icon={dark ? "Sun" : "Moon"}
          label={zh ? (dark ? "切换浅色主题" : "切换深色主题") : (dark ? "Use light theme" : "Use dark theme")}
          onPress={() => setDarkOverride(!dark)} />
        <a className="chrome-button" href="https://github.com/Mrbunker/paseo-json-formatter" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub"><CodeXml size={14} /></a>
      </nav>
    </header>
    <main className="formatter"><View style={{ flex: 1, minHeight: 0 }}>
      <JsonPanel theme={theme} layout={{ compact, platform: "web" }} tab={tab} host={{ id: "browser", label: "Browser" }}
        workspaceId="browser" params={{}} revision={0} context="workspace" initialSource={initialSource} />
    </View></main>
    {notice ? <div role={notice.variant === "error" ? "alert" : "status"} className="toast">{notice.message}<button className="chrome-button" aria-label={zh ? "关闭" : "Dismiss"} onClick={() => setNotice(null)}>×</button></div> : null}
  </ToastProvider></LocaleProvider>;
}

createRoot(document.getElementById("root")!).render(<App />);
