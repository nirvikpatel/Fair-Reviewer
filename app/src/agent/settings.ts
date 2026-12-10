/**
 * Which model answers "Ask the graph": Fair Reviewer's model on Cloudflare Workers AI (the
 * default), or a provider the visitor pays for with their own API key.
 *
 * The key never goes to Fair Reviewer's server. It is kept in this tab (sessionStorage) unless
 * the visitor asks to remember it on this device (localStorage), and app/src/agent/providers.ts
 * sends it only to the chosen provider's API.
 */
import { useSyncExternalStore } from "react";

export type OwnProvider = "openai" | "anthropic" | "gemini" | "openrouter";
export type ProviderId = "cloudflare" | OwnProvider;

export const PROVIDERS: Record<OwnProvider, { label: string; keyPlaceholder: string; keyUrl: string; keyPage: string }> = {
  openai: { label: "OpenAI", keyPlaceholder: "sk-…", keyUrl: "https://platform.openai.com/api-keys", keyPage: "platform.openai.com" },
  anthropic: { label: "Anthropic", keyPlaceholder: "sk-ant-…", keyUrl: "https://console.anthropic.com/settings/keys", keyPage: "console.anthropic.com" },
  gemini: { label: "Google Gemini", keyPlaceholder: "AIza…", keyUrl: "https://aistudio.google.com/apikey", keyPage: "aistudio.google.com" },
  openrouter: { label: "OpenRouter", keyPlaceholder: "sk-or-…", keyUrl: "https://openrouter.ai/settings/keys", keyPage: "openrouter.ai" },
};

export interface AiSettings {
  provider: ProviderId;
  /** Model id at the chosen provider (own key only). */
  model: string;
  key: string;
  /** Keep the key after the tab closes. */
  remember: boolean;
}

const PREFS = "fair-reviewer.ai.v1";
const KEY = "fair-reviewer.ai.key.v1";
const DEFAULTS: AiSettings = { provider: "cloudflare", model: "", key: "", remember: false };

function read(): AiSettings {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || "{}") as Partial<AiSettings>;
    const provider: ProviderId = p.provider && (p.provider === "cloudflare" || p.provider in PROVIDERS) ? p.provider : "cloudflare";
    const key = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || "";
    return { provider, model: typeof p.model === "string" ? p.model : "", key, remember: Boolean(p.remember) };
  } catch {
    return DEFAULTS;
  }
}

let current: AiSettings = typeof window === "undefined" ? DEFAULTS : read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function getAiSettings(): AiSettings {
  return current;
}

export function saveAiSettings(next: AiSettings) {
  current = { ...next, key: next.key.trim(), model: next.model.trim() };
  try {
    localStorage.setItem(PREFS, JSON.stringify({ provider: current.provider, model: current.model, remember: current.remember }));
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
    if (current.key) (current.remember ? localStorage : sessionStorage).setItem(KEY, current.key);
  } catch {
    /* private mode: the settings last until the page reloads */
  }
  emit();
}

export function removeAiKey() {
  saveAiSettings({ ...current, key: "", model: "", provider: "cloudflare" });
}

/** The settings that will answer the next question: an own provider only when it has a key and a model. */
export function activeAi(s: AiSettings = current): { provider: ProviderId; model: string; key: string } {
  if (s.provider !== "cloudflare" && s.key && s.model) return { provider: s.provider, model: s.model, key: s.key };
  return { provider: "cloudflare", model: "", key: "" };
}

/** A short name for who answers, such as "OpenAI · gpt-x" or "Cloudflare Workers AI". */
export function aiLabel(s: AiSettings = current): string {
  const a = activeAi(s);
  return a.provider === "cloudflare" ? "Cloudflare Workers AI" : `${PROVIDERS[a.provider].label} · ${a.model}`;
}

export function useAiSettings(): AiSettings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

// The settings dialog lives in the dashboard shell; any page can open it.
let open = false;
const openListeners = new Set<() => void>();
export function setAiSettingsOpen(v: boolean) {
  open = v;
  openListeners.forEach((l) => l());
}
export function useAiSettingsOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      openListeners.add(l);
      return () => openListeners.delete(l);
    },
    () => open,
  );
}
