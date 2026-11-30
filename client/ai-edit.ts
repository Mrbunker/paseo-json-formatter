import type { usePaseo } from "@getpaseo/plugin/client";
import { aiModels, aiEditPrompt, validateAiJson, type AiModel } from "../shared/ai-edit";

/** Uses public SDK operations and the host's metadata-generation model configuration. */
export async function editWithAi(paseo: ReturnType<typeof usePaseo>, workspaceId: string, directory: string,
  text: string, instruction: string, signal: AbortSignal, current?: AiModel): Promise<string> {
  const [settings, snapshot] = await Promise.all([paseo.config.get(), paseo.providers.waitForReady({ cwd: directory })]);
  signal.throwIfAborted();
  const candidates = aiModels(settings.config.metadataGeneration.providers, snapshot.entries, current);
  if (!candidates.length) throw new Error("aiNoModel");
  let failure = "aiEditFailed";
  for (const candidate of candidates) {
    signal.throwIfAborted();
    let agent: Awaited<ReturnType<typeof paseo.agents.create>> | undefined;
    let rejectAbort: ((error: Error) => void) | undefined;
    const abort = () => { rejectAbort?.(new Error("aiCancelled")); };
    try {
      const entry = snapshot.entries.find((entry) => entry.provider === candidate.provider);
      const mode = entry?.modes?.find((mode) => /^(read-only|ask|plan)$/i.test(mode.id));
      agent = await paseo.workspaces.ref(workspaceId).agents.create({
        background: true, title: "JSON edit",
        config: { provider: candidate.model ? `${candidate.provider}/${candidate.model}` : candidate.provider,
          ...(candidate.thinkingOptionId ? { thinkingOptionId: candidate.thinkingOptionId } : {}),
          ...(mode ? { modeId: mode.id } : {}), mcpServers: {},
          systemPrompt: "You edit JSON in your reply only. Never use tools or modify files. Return the complete JSON document." },
      });
      signal.addEventListener("abort", abort, { once: true });
      signal.throwIfAborted();
      const cancelled = new Promise<never>((_, reject) => { rejectAbort = reject; });
      const response = await Promise.race([agent.run(aiEditPrompt(text, instruction), { timeoutMs: 60000 }), cancelled]);
      signal.throwIfAborted();
      if (response.status !== "idle" || !response.lastMessage) throw new Error(response.status === "timeout" ? "aiTimeout" : "aiEditFailed");
      return validateAiJson(response.lastMessage);
    } catch (cause) {
      signal.throwIfAborted();
      failure = cause instanceof Error && ["aiTimeout", "aiInvalidResult"].includes(cause.message) ? cause.message : "aiEditFailed";
    } finally {
      signal.removeEventListener("abort", abort);
      if (agent) await agent.archive().catch(() => {});
    }
  }
  throw new Error(failure);
}
