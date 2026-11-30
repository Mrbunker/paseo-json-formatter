import type { ToastApi, ToastVariant } from "@getpaseo/plugin/client/ui";

export type ToastNotice = { message: string; variant: ToastVariant; durationMs: number };

/** Match Paseo's toast defaults and publish a new notice for repeated messages. */
export function createToastApi(publish: (notice: ToastNotice) => void): ToastApi {
  const show: ToastApi["show"] = (message, options = {}) => {
    if (!message) return;
    publish({ message, variant: options.variant ?? "default", durationMs: options.durationMs ?? 2200 });
  };
  return { show, error: (message) => show(message, { variant: "error", durationMs: 3200 }) };
}
