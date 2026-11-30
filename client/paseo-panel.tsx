import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAgent, useAgents, useComposers, usePaseo, useTranslation, useWorkspace,
  type PluginComposer, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import type { PluginAttachmentItem } from "@getpaseo/plugin";
import { jsonAttachment } from "../shared/json-attachment";
import { messages } from "./messages";
import { JsonPanel, type AskAgentStage } from "./json-panel";
import { editWithAi } from "./ai-edit";

type PendingReference = { agentId: string; item: PluginAttachmentItem; onProgress?: (stage: AskAgentStage) => void; resolve(): void; reject(error: Error): void };

/** This wrapper is loaded only by Paseo; the Pages build renders JsonPanel directly. */
export function PaseoJsonPanel(props: PluginWorkspacePanelProps & {
  attachJson(composer: PluginComposer, item: PluginAttachmentItem): void;
}) {
  const paseo = usePaseo();
  const { t } = useTranslation(messages);
  const directory = useWorkspace(props.workspaceId, (workspace) => workspace.directory);
  const query = useMemo(() => ({ hosts: [props.host.id], where: (agent: { workspaceId: string; background: boolean; status: string }) =>
    agent.workspaceId === props.workspaceId && !agent.background && agent.status !== "closed", orderBy: ["lastActivityAt", "desc"] as const }), [props.workspaceId, props.host.id]);
  const recentRefs = useAgents(query);
  const recent = useAgent(recentRefs[0] ?? "", (agent) => ({ provider: agent.provider, model: agent.model,
    mode: agent.currentModeId, thinking: agent.thinkingOptionId }));
  const [templateComposer] = useComposers({ agentId: recentRefs[0]?.id ?? "" });
  const [target, setTarget] = useState("");
  const [composer] = useComposers({ agentId: target });
  const pending = useRef<PendingReference | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const creating = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timeout.current) clearTimeout(timeout.current);
      pending.current?.reject(new Error(t("askAgentFailed")));
      pending.current = null;
    };
  }, []);

  useEffect(() => {
    const request = pending.current;
    if (!composer || !request || request.agentId !== target) return;
    pending.current = null;
    if (timeout.current) clearTimeout(timeout.current);
    try {
      props.attachJson(composer, request.item);
      request.onProgress?.("openingAgent");
      // Opening the tab is synchronous. Focusing is best effort and must not hold
      // the button busy for the composer's 15-second focus timeout.
      props.navigation?.openAgent({ agentId: request.agentId });
      void Promise.resolve().then(() => composer.focus({ selection: { start: 0, end: 0 } })).catch(() => {});
      request.resolve();
    } catch { request.reject(new Error(t("askAgentFailed"))); }
  }, [composer, target, props.attachJson, props.navigation, t]);

  const ask = useCallback(async (text: string, onProgress?: (stage: AskAgentStage) => void) => {
    if (creating.current) return;
    if (!directory || !props.navigation) throw new Error(t("paseoOnly"));
    creating.current = true;
    const item = jsonAttachment(text);
    try {
      let config: { provider: string; modeId?: string; thinkingOptionId?: string; options?: PluginComposer["agent"]["options"] };
      if (recent) {
        config = { provider: recent.model ? `${recent.provider}/${recent.model}` : recent.provider,
          ...(recent.mode ? { modeId: recent.mode } : {}), ...(recent.thinking ? { thinkingOptionId: recent.thinking } : {}),
          ...(templateComposer ? { options: { ...templateComposer.agent.options } } : {}) };
      } else {
        const snapshot = await paseo.providers.waitForReady({ cwd: directory });
        const provider = snapshot.entries.find((entry) => entry.enabled && entry.status === "ready");
        if (!provider) throw new Error(t("noAgentProvider"));
        const model = provider.models?.find((entry) => entry.isDefault && entry.isSelectable !== false)
          ?? provider.models?.find((entry) => entry.isSelectable !== false);
        config = { provider: model ? `${provider.provider}/${model.id}` : provider.provider };
      }
      if (!mounted.current) return;
      onProgress?.("creatingAgent");
      const agent = await paseo.workspaces.ref(props.workspaceId).agents.create({ config, title: t("jsonAgentTitle") });
      if (!mounted.current) return;
      onProgress?.("attachingJson");
      await new Promise<void>((resolve, reject) => {
        pending.current = { agentId: agent.id, item, onProgress, resolve, reject };
        timeout.current = setTimeout(() => {
          const request = pending.current;
          if (request?.agentId === agent.id) {
            pending.current = null;
            props.navigation?.openAgent({ agentId: agent.id });
            reject(new Error(t("askAgentFailed")));
          }
        }, 15000);
        setTarget(agent.id);
      });
    } finally { creating.current = false; }
  }, [directory, recent, templateComposer, paseo, props.workspaceId, props.navigation, t]);

  const edit = useCallback((text: string, instruction: string, signal: AbortSignal) => {
    if (!directory) throw new Error("aiEditFailed");
    return editWithAi(paseo, props.workspaceId, directory, text, instruction, signal,
      recent ? { provider: recent.provider, model: recent.model ?? undefined, thinkingOptionId: recent.thinking ?? undefined } : undefined);
  }, [paseo, props.workspaceId, directory, recent]);

  return <JsonPanel {...props} onAskAgent={ask} onAiEdit={edit} />;
}
