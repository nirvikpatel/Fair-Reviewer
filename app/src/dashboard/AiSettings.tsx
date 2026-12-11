import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, CircleAlert, CircleCheck, ExternalLink, KeyRound } from "lucide-react";
import { Modal } from "../components/Modal";
import { Button, Segmented, Spinner, cx } from "../components/ui";
import {
  PROVIDERS, getAiSettings, removeAiKey, saveAiSettings, setAiSettingsOpen, useAiSettings, useAiSettingsOpen,
  type AiSettings, type OwnProvider,
} from "../agent/settings";
import { AgentError, listModels } from "../agent/providers";

const inputClass = "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring";
const OWN: OwnProvider[] = ["openai", "anthropic", "gemini", "openrouter"];

type KeyCheck = { state: "idle" } | { state: "checking" } | { state: "ok"; count: number } | { state: "error"; message: string };

/**
 * The model id: a searchable list once the key has been checked, a text field before that.
 * Every model stays visible whatever is selected (a datalist would only show the ones that
 * match the current value), and a typed id that is not in the list can still be used.
 */
function ModelPicker({ value, models, onChange }: { value: string; models: string[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const query = q.trim().toLowerCase();
  const shown = query ? models.filter((m) => m.toLowerCase().includes(query)) : models;
  const custom = q.trim() && !models.includes(q.trim()) ? q.trim() : "";
  const options = custom ? [...shown, custom] : shown;

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, models.indexOf(value)));
    search.current?.focus({ preventScroll: true });
    // Scroll the dialog so the whole list is in view.
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, q]);
  useEffect(() => setOpen(false), [models]);

  if (!models.length) {
    return (
      <input
        className={cx(inputClass, "font-mono text-[13px]")}
        aria-label="Model"
        autoComplete="off"
        spellCheck={false}
        placeholder="Check the key to list models, or type a model id"
        value={value}
        maxLength={200}
        onChange={(e) => onChange(e.target.value.trim())}
      />
    );
  }

  const pick = (m: string) => {
    onChange(m);
    setOpen(false);
    setQ("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(options.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (options[active]) pick(options[active]);
    } else if (e.key === "Escape") {
      // Close the list, not the whole dialog.
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        aria-label="Model"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cx(inputClass, "flex items-center justify-between gap-2 text-left font-mono text-[13px]")}
      >
        <span className={cx("truncate", !value && "font-sans text-muted-foreground")}>{value || "Choose a model"}</span>
        <ChevronDown size={14} className={cx("shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div ref={box} className="mt-1.5 scroll-mb-4 overflow-hidden rounded-md border bg-background shadow-sm">
          <div className="border-b p-1.5">
            <input
              ref={search}
              className="h-8 w-full rounded px-2 text-sm outline-none placeholder:text-muted-foreground"
              placeholder={`Search ${models.length} models, or type a model id`}
              aria-label="Search models"
              aria-controls="ai-model-list"
              autoComplete="off"
              spellCheck={false}
              value={q}
              maxLength={200}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
            />
          </div>
          <ul ref={list} id="ai-model-list" role="listbox" aria-label="Models" className="max-h-56 overflow-y-auto p-1">
            {options.map((m, i) => {
              const isCustom = Boolean(custom) && i === options.length - 1;
              return (
                <li
                  key={`${isCustom ? "custom:" : ""}${m}`}
                  data-i={i}
                  role="option"
                  aria-selected={m === value}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(m)}
                  className={cx("flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-[13px]", i === active && "bg-accent")}
                >
                  <span className="truncate">
                    {isCustom ? <>Use <span className="font-mono">{m}</span></> : <span className="font-mono">{m}</span>}
                  </span>
                  {m === value && <Check size={14} className="shrink-0" />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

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
  const [check, setCheck] = useState<KeyCheck>({ state: "idle" });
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

            {/* Not a <label>: a label would pass clicks on the list to the button. */}
            <div>
              <span className="font-medium">Model</span>
              <div className="mt-1.5">
                <ModelPicker value={draft.model} models={models} onChange={(model) => setDraft((d) => ({ ...d, model }))} />
              </div>
              <span className="mt-1 block text-[12.5px] text-muted-foreground">The model must support tool calls (function calling).</span>
            </div>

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
