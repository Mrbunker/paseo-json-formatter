import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createInstance } from "i18next";
import type { defineTranslations as SDKDefineTranslations, useTranslation as SDKUseTranslation, PluginMessage } from "@getpaseo/plugin/client";

const Locale = createContext("en");
export function LocaleProvider({ locale, children }: { locale: string; children: ReactNode }) {
  return <Locale.Provider value={locale}>{children}</Locale.Provider>;
}

// Only the standalone build uses this adapter; Paseo keeps its own runtime.
export const defineTranslations: typeof SDKDefineTranslations = (definition) => {
  return { resources: definition.resources, message: (key, ...args) => ({ key, options: args[0] }) as unknown as PluginMessage };
};

export const useTranslation: typeof SDKUseTranslation = (messages) => {
  const locale = useContext(Locale);
  const engine = useMemo(() => {
    const instance = createInstance();
    void instance.init({ initAsync: false, lng: locale, fallbackLng: "en",
      resources: Object.fromEntries(Object.entries(messages.resources).map(([language, translation]) => [language, { translation }])),
      interpolation: { escapeValue: false }, returnNull: false });
    return instance;
  }, [locale, messages]);
  return { locale, t: (key, ...args) => String(engine.t(String(key), args[0] ?? {})) };
};

export async function openExternalUrl(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Unsupported URL");
  window.open(parsed.href, "_blank", "noopener,noreferrer");
}
