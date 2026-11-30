import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { Braces, CodeXml, Moon, Sun } from "lucide-react";
import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { JsonPanel } from "../client/json-panel";
import { LocaleProvider } from "./runtime";
import { ToastProvider } from "./ui";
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
  const compact = useMedia("(max-width: 760px)");
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const [darkOverride, setDarkOverride] = useState<boolean | null>(null);
  const dark = darkOverride ?? systemDark;
  const [locale, setLocale] = useState(() => navigator.language.startsWith("zh") ? "zh-CN" : "en");
  const zh = locale === "zh-CN";
  const [notice, setNotice] = useState("");
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.title = `${zh ? "JSON 格式化" : "JSON formatter"} · Paseo`;
  }, [locale, dark, zh]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const toast = useMemo(() => ({ error: setNotice }), []);
  const tab = useMemo<PluginWorkspacePanelProps["tab"]>(() => ({
    // Browser clipboard access starts with the user's Paste action.
    state: { clipboardReadAttempted: true }, setState() {}, setModified() {},
  }), []);
  const theme: PluginWorkspacePanelProps["theme"] = { colors: {
    surface0: dark ? "#0d1117" : "#ffffff", surface1: dark ? "#161b22" : "#f6f8fa",
    surface2: dark ? "#21262d" : "#eaeef2", border: dark ? "#30363d" : "#d0d7de",
    foreground: dark ? "#e6edf3" : "#1f2328", foregroundMuted: dark ? "#8b949e" : "#656d76",
    accent: dark ? "#58a6ff" : "#0969da", accentForeground: "#ffffff",
    statusSuccess: dark ? "#3fb950" : "#1a7f37", statusWarning: "#bf8700", statusDanger: dark ? "#f85149" : "#cf222e",
  } };
  return <LocaleProvider locale={locale}><ToastProvider value={toast}>
    <header className="page-header">
      <div className="brand"><Braces size={23} /><h1>{zh ? "JSON 格式化" : "JSON formatter"}</h1><span className="byline">Paseo</span></div>
      <nav aria-label={zh ? "页面设置" : "Page settings"}>
        <select aria-label={zh ? "语言" : "Language"} value={locale} onChange={(event) => setLocale(event.target.value)}>
          <option value="en">English</option><option value="zh-CN">简体中文</option>
        </select>
        <button aria-label={zh ? (dark ? "切换浅色主题" : "切换深色主题") : (dark ? "Use light theme" : "Use dark theme")}
          onClick={() => setDarkOverride(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        <a href="https://github.com/Mrbunker/paseo-json-formatter" target="_blank" rel="noopener noreferrer" aria-label="GitHub"><CodeXml size={18} /></a>
      </nav>
    </header>
    <main className="formatter"><View style={{ flex: 1, minHeight: 0 }}>
      <JsonPanel theme={theme} layout={{ compact, platform: "web" }} tab={tab} host={{ id: "browser", label: "Browser" }}
        workspaceId="browser" params={{}} revision={0} context="workspace" />
    </View></main>
    <footer>{zh ? "内容仅在当前浏览器处理，不上传、不保存。" : "Processed in your browser. Your JSON is never uploaded or saved."}</footer>
    {notice ? <div role="alert" className="toast">{notice}<button aria-label={zh ? "关闭" : "Dismiss"} onClick={() => setNotice("")}>×</button></div> : null}
  </ToastProvider></LocaleProvider>;
}

createRoot(document.getElementById("root")!).render(<App />);
