import { useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, ExternalLink, KeyRound } from "lucide-react";
import { Modal } from "../components/Modal";
import { Button, Segmented, Spinner, cx } from "../components/ui";
import {
  PROVIDERS, getAiSettings, removeAiKey, saveAiSettings, setAiSettingsOpen, useAiSettings, useAiSettingsOpen,
  type AiSettings, type OwnProvider,
} from "../agent/settings";
import { AgentError, listModels } from "../agent/providers";

const inputClass = "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring";
const OWN: OwnProvider[] = ["openai", "anthropic", "gemini", "openrouter"];

type Check = { state: "idle" } | { state: "checking" } | { state: "ok"; count: number } | { state: "error"; message: string };

/** Fair Reviewer's model on Workers AI, as reported by /api/status. */
function useHosted(open: boolean) {
  const [hosted, setHosted] = useState<{ enabled: boolean; model: string } | null>(null);
  useEffect(() => {
    if (!open || hosted) return;
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b?.ai && setHosted({ enabled: Boolean(b.ai.enabled), model: String(b.ai.model || "").split("/").pop() || "" }))
      .catch(() => undefined);
  }, [open, hosted]);
  return hosted;
}

function Choice({ checked, onSelect, title, children }: { checked: boolean; onSelect: () => void; title: string; children: ReactNode }) {
  return (
    <label className={cx("flex cursor-pointer gap-3 rounded-lg border p-3.5 transition-colors", checked ? "border-foreground/40 bg-subtle" : "hover:bg-subtle/60")}>
      <input type="radio" name="ai-provider" className="mt-1 accent-current" checked={checked} onChange={onSelect} />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{children}</span>
      </span>
    </label>
  );
}

/** Settings for "Ask the graph": Fair Reviewer's hosted model, or the visitor's own API key. */
export function AiSettingsDialog() {
  const open = useAiSettingsOpen();
  const saved = useAiSettings();
  const hosted = useHosted(open);
  const [draft, setDraft] = useState<AiSettings>(saved);
  const [lastOwn, setLastOwn] = useState<OwnProvider>("openai");
  const [models, setModels] = useState<string[]>([]);
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const [problem, setProblem] = useState("");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const s = getAiSettings();
    setDraft(s);
    if (s.provider !== "cloudflare") setLastOwn(s.provider);
    setModels([]);
    setCheck({ state: "idle" });
    setProblem("");
    return () => abort.current?.abort();
  }, [open]);

  const close = () => setAiSettingsOpen(false);
  const own = draft.provider !== "cloudflare";
  const provider: OwnProvider = draft.provider === "cloudflare" ? lastOwn : draft.provider;
  const info = PROVIDERS[provider];

  const pickProvider = (p: OwnProvider) => {
    if (p === draft.provider) return;
    abort.current?.abort();
    setLastOwn(p);
    // A key and model belong to one provider.
    setDraft({ ...draft, provider: p, key: p === saved.provider ? saved.key : "", model: p === saved.provider ? saved.model : "" });
    setModels([]);
    setCheck({ state: "idle" });
    setProblem("");
  };

  const runCheck = async () => {
    if (!draft.key.trim()) {
      setProblem(`Paste your ${info.label} API key first.`);
      return;
    }
    setProblem("");
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setCheck({ state: "checking" });
    try {
      const list = await listModels(provider, draft.key.trim(), ctl.signal);
      if (ctl.signal.aborted) return;
      setModels(list);
      setCheck({ state: "ok", count: list.length });
      if (list.length && !list.includes(draft.model)) setDraft((d) => ({ ...d, model: list[0] }));
    } catch (err) {
      if (ctl.signal.aborted) return;
      setCheck({ state: "error", message: err instanceof AgentError || err instanceof Error ? err.message : String(err) });
    }
  };

  const save = () => {
    if (own && (!draft.key.trim() || !draft.model.trim())) {
      setProblem(!draft.key.trim() ? `Paste your ${info.label} API key, or choose Fair Reviewer's model.` : "Choose or type a model.");
      return;
    }
    saveAiSettings(own ? draft : { ...draft, provider: "cloudflare" });
    close();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Settings"
      footer={
        <>
          {saved.key && (
            <Button variant="ghost" className="mr-auto" onClick={() => { removeAiKey(); setDraft(getAiSettings()); setModels([]); setCheck({ state: "idle" }); }}>
              Remove saved key
            </Button>
          )}
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={save}>Save</Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div>
          <div className="font-medium">AI model for Ask the graph</div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            The model only plans the steps and writes the answer. The graph in this tab runs every step and checks every fact it cites, whichever model you choose.
          </p>
        </div>

        <div className="space-y-2">
          <Choice checked={!own} onSelect={() => setDraft({ ...draft, provider: "cloudflare" })} title="Fair Reviewer's model">
            {hosted?.model || "gpt-oss-120b"} on Cloudflare Workers AI. Free to use, with a daily limit.
            {hosted && !hosted.enabled && <span className="text-conflict"> Turned off on this server right now.</span>}
          </Choice>
          <Choice checked={own} onSelect={() => setDraft({ ...draft, provider, key: provider === saved.provider ? saved.key : draft.key })} title="Your own API key">
            OpenAI, Anthropic, Google Gemini or OpenRouter. This browser calls the provider directly, and the usage is billed to your account.
          </Choice>
        </div>

        {own && (
          <div className="space-y-4 rounded-lg border p-4">
            <Segmented value={provider} options={OWN.map((p) => ({ value: p, label: PROVIDERS[p].label }))} onChange={pickProvider} />

            <label className="block">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{info.label} API key</span>
                <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Get a key at {info.keyPage} <ExternalLink size={12} />
                </a>
              </span>
              <div className="mt-1.5 flex gap-2">
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={info.keyPlaceholder}
                  value={draft.key}
                  maxLength={400}
                  data-autofocus
                  onChange={(e) => {
                    setDraft({ ...draft, key: e.target.value.trim() });
                    setCheck({ state: "idle" });
                  }}
                />
                <Button type="button" onClick={runCheck} disabled={check.state === "checking"} className="shrink-0">
                  {check.state === "checking" ? <Spinner size={13} /> : <KeyRound size={14} />} Check key
                </Button>
              </div>
            </label>
            {check.state === "ok" && (
              <p className="flex items-start gap-1.5 text-[13px] text-clean">
                <CircleCheck size={14} className="mt-0.5 shrink-0" />
                {check.count ? `The key works. ${check.count} model${check.count > 1 ? "s" : ""} to choose from.` : "The key works. Type the model id below."}
              </p>
            )}
            {check.state === "error" && (
              <p className="flex items-start gap-1.5 text-[13px] text-conflict">
                <CircleAlert size={14} className="mt-0.5 shrink-0" /> {check.message}
              </p>
            )}

            <label className="block">
              <span className="font-medium">Model</span>
              <input
                className={cx(inputClass, "mt-1.5 font-mono text-[13px]")}
                list="ai-models"
                autoComplete="off"
                spellCheck={false}
                placeholder={models.length ? "Choose from the list or type an id" : "Check the key to list models, or type a model id"}
                value={draft.model}
                maxLength={200}
                onChange={(e) => setDraft({ ...draft, model: e.target.value.trim() })}
              />
              <datalist id="ai-models">
                {models.map((m) => <option key={m} value={m} />)}
              </datalist>
              <span className="mt-1 block text-[12.5px] text-muted-foreground">The model must support tool calls (function calling).</span>
            </label>

            <label className="flex items-start gap-2.5">
              <input type="checkbox" className="mt-0.5 accent-current" checked={draft.remember} onChange={(e) => setDraft({ ...draft, remember: e.target.checked })} />
              <span>
                <span className="font-medium">Remember the key on this device</span>
                <span className="block text-[12.5px] text-muted-foreground">Otherwise it is forgotten when you close this tab.</span>
              </span>
            </label>

            <p className="rounded-md bg-subtle px-3 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
              Your key stays in this browser and is sent only to {info.label}. Fair Reviewer's server never receives it. Your questions and the facts the tools look up
              (names, paper titles) go to {info.label} under its terms{provider === "gemini" ? ", sent with storage turned off" : ""}.
            </p>
          </div>
        )}
        {problem && (
          <p className="flex items-start gap-1.5 text-[13px] text-conflict">
            <CircleAlert size={14} className="mt-0.5 shrink-0" /> {problem}
          </p>
        )}
      </div>
    </Modal>
  );
}
