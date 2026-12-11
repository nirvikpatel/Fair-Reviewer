import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, CircleAlert, Download, FileUp, FolderOpen, LockKeyhole, Play, Trash2, Upload, X } from "lucide-react";
import { useData } from "../state/data";
import { navigate } from "../lib/router";
import { assetUrl } from "../lib/assets";
import { download } from "../lib/download";
import { Badge, Button, Card, CardBody, CardHeader, Disclosure, PageHeader, Spinner, cx } from "../components/ui";
import { LIMITS, TEMPLATES, parsePairs, parsePapers, parseReviewers, refKey, type Parsed } from "../own/files";
import { BuildError, buildCommittee, isGraphFile, type BuildSettings } from "../own/build";
import { loadCommittee } from "../own/store";

type Kind = "papers" | "reviewers" | "pairs";
type Loaded = { name: string; text: string };

const SAMPLE = {
  name: "Sample: recommender-systems committee",
  files: { papers: assetUrl("samples/papers.csv"), reviewers: assetUrl("samples/reviewers.csv"), pairs: assetUrl("samples/pairs.csv") } as Record<Kind, string>,
  /** The same sample, built earlier by the same code, for when OpenAlex cannot be reached. */
  prebuilt: assetUrl("samples/committee.json"),
};

async function readFile(f: File, maxBytes: number): Promise<string> {
  if (f.size > maxBytes) throw new Error(`${f.name} is larger than ${Math.round(maxBytes / 1_000_000)} MB.`);
  return f.text();
}

function FileSlot({ kind, label, hint, required, file, parsed, onFile, onClear }: {
  kind: Kind;
  label: string;
  hint: ReactNode;
  required?: boolean;
  file?: Loaded;
  parsed?: Parsed<unknown>;
  onFile: (f: File) => void;
  onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const errors = parsed?.errors || [];
  const warnings = parsed?.warnings || [];
  const ok = file && parsed && !errors.length;
  return (
    <div
      className={cx("rounded-xl border p-4 transition-colors", over && "border-foreground bg-subtle", errors.length > 0 && "border-conflict/40")}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className="font-mono">{kind}.csv</span>
            {required ? <Badge tone="neutral">required</Badge> : <Badge tone="outline">optional</Badge>}
            {ok && <Check size={15} className="text-clean" />}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{label}</p>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">{hint}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {file && (
            <Button size="sm" variant="ghost" onClick={onClear} aria-label={`Remove ${kind}.csv`}>
              <X size={14} />
            </Button>
          )}
          <Button size="sm" onClick={() => input.current?.click()}>
            <FileUp size={14} /> {file ? "Replace" : "Choose file"}
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = "";
          }}
        />
      </div>
      {file && (
        <div className="mt-3 rounded-lg bg-subtle px-3 py-2 text-[13px]">
          <span className="font-medium">{file.name}</span>
          {parsed && !errors.length && <span className="text-muted-foreground"> · {parsed.rows.length} usable row{parsed.rows.length === 1 ? "" : "s"}</span>}
        </div>
      )}
      {!file && <p className="mt-3 text-[12.5px] text-muted-foreground">Or drop the file here.</p>}
      {errors.length > 0 && (
        <ul className="mt-3 space-y-1 text-[13px] text-conflict">
          {errors.map((e) => <li key={e} className="flex gap-1.5"><CircleAlert size={14} className="mt-0.5 shrink-0" /> {e}</li>)}
        </ul>
      )}
      {warnings.length > 0 && (
        <details className="mt-2 text-[13px] text-muted-foreground">
          <summary className="cursor-pointer select-none text-tie">{warnings.length} row{warnings.length === 1 ? "" : "s"} skipped or adjusted</summary>
          <ul className="mt-1.5 space-y-1 pl-4">{warnings.map((w) => <li key={w} className="list-disc">{w}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[12.5px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

const inputClass = "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring";

function LoadedCommittee() {
  const { slots, setMode, clearOwn } = useData();
  const own = slots.own;
  const [confirm, setConfirm] = useState(false);
  if (own.status !== "ready" || !own.info?.meta.own) return null;
  const s = own.info.meta.own;
  const missing = s.unresolved;
  return (
    <Card className="mb-6 border-foreground/70">
      <CardHeader
        title={<span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-clean" /> {own.info.meta.conference.name}</span>}
        description={`${s.papers} papers · ${s.reviewers} reviewers · ${(own.base?.counts.works || 0).toLocaleString()} publications from OpenAlex · built ${new Date(s.builtAt).toLocaleString()}`}
      />
      <CardBody className="pt-4">
        {s.note && <p className="mb-4 rounded-lg bg-subtle px-3.5 py-3 text-[13.5px] leading-relaxed text-muted-foreground">{s.note}</p>}
        {missing.length > 0 && (
          <div className="mb-4 rounded-lg border border-tie/40 bg-tie-soft/40 px-3.5 py-3 text-[13.5px]">
            <div className="font-medium text-tie">{missing.length} id{missing.length === 1 ? " was" : "s were"} not found on OpenAlex</div>
            <p className="mt-1 text-muted-foreground">
              Reviewers who were not found are left out of the committee; conflicts with authors who were not found cannot be checked. Check these ids:
            </p>
            <p className="mt-1.5 font-mono text-[12px] text-muted-foreground">{missing.slice(0, 20).map((m) => `${m.id} (${m.role})`).join(", ")}{missing.length > 20 ? " …" : ""}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => { setMode("own"); navigate("/app"); }}>Open the dashboard <ArrowRight size={15} /></Button>
          <Button
            onClick={async () => {
              const file = await loadCommittee();
              if (file) download("fair-reviewer-committee.json", JSON.stringify(file), "application/json");
            }}
          >
            <Download size={15} /> Save committee file
          </Button>
          {!confirm ? (
            <Button variant="ghost" onClick={() => setConfirm(true)}><Trash2 size={15} /> Remove my data</Button>
          ) : (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              Remove this committee and its audit log from this browser?
              <Button size="sm" variant="danger" onClick={async () => { await clearOwn(); setConfirm(false); }}>Remove</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
            </span>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

/** The guide's "Try the sample files" button bumps a counter; each new value runs the sample once. */
let lastSample = 0;

export default function Setup({ onGuide, sample = 0 }: { onGuide: () => void; sample?: number }) {
  const { buildOwn, slots } = useData();
  const [files, setFiles] = useState<Partial<Record<Kind, Loaded>>>({});
  const [readError, setReadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<BuildSettings>({
    name: "",
    year: new Date().getFullYear(),
    perPaper: 3,
    load: 4,
    scoreMax: 10,
    apiKey: "",
  });
  const [progress, setProgress] = useState<{ step: string; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const openInput = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => {
    const papers = files.papers ? parsePapers(files.papers.text) : undefined;
    const reviewers = files.reviewers ? parseReviewers(files.reviewers.text) : undefined;
    const pairs =
      files.pairs && papers && reviewers
        ? parsePairs(files.pairs.text, new Set(papers.rows.map((p) => p.ref)), new Set(reviewers.rows.map((r) => refKey(r.id))))
        : undefined;
    return { papers, reviewers, pairs };
  }, [files]);

  const people = useMemo(() => {
    const s = new Set<string>();
    parsed.papers?.rows.forEach((p) => p.authors.forEach((a) => s.add(refKey(a))));
    parsed.reviewers?.rows.forEach((r) => s.add(refKey(r.id)));
    return s.size;
  }, [parsed]);
  const limit = settings.apiKey.trim() ? LIMITS.peopleWithKey : LIMITS.people;
  const hasScores = parsed.pairs?.rows.some((r) => r.score !== null);
  const ready =
    parsed.papers && !parsed.papers.errors.length && parsed.reviewers && !parsed.reviewers.errors.length && (!parsed.pairs || !parsed.pairs.errors.length) && people <= limit;
  const building = progress !== null;

  const setFile = async (kind: Kind, f: File) => {
    setReadError(null);
    try {
      const text = await readFile(f, LIMITS.fileBytes);
      setFiles((x) => ({ ...x, [kind]: { name: f.name, text } }));
    } catch (e) {
      setReadError((e as Error).message);
    }
  };

  /** Load the sample as built earlier, when the live OpenAlex lookups cannot run. */
  const loadPrebuiltSample = async (reason: string) => {
    setProgress({ step: "Loading the sample as built earlier", pct: 60 });
    const res = await fetch(SAMPLE.prebuilt);
    const data: unknown = res.ok ? await res.json() : null;
    if (!isGraphFile(data) || !data.meta.own) throw new Error("The prebuilt sample could not be loaded.");
    const builtOn = new Date(data.meta.own.builtAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    const file = { ...data, meta: { ...data.meta, mode: "own" as const, own: { ...data.meta.own, note: `${reason} This is the same sample, built from OpenAlex by the same code on ${builtOn}.` } } };
    await buildOwn(file, (step, pct) => setProgress({ step: `Loading into Relate: ${step.toLowerCase()}`, pct: 60 + pct * 0.38 }));
  };

  const build = async (input = parsed, s = settings, isSample = false) => {
    if (!input.papers || !input.reviewers) return;
    const ac = new AbortController();
    abort.current = ac;
    setError(null);
    setProgress({ step: "Starting", pct: 1 });
    try {
      try {
        const file = await buildCommittee(
          { papers: input.papers.rows, reviewers: input.reviewers.rows, pairs: input.pairs?.rows || [], settings: s },
          (step, pct) => setProgress({ step, pct: pct * 0.9 }),
          ac.signal,
        );
        await buildOwn(file, (step, pct) => setProgress({ step: `Loading into Relate: ${step.toLowerCase()}`, pct: 90 + pct * 0.08 }));
      } catch (e) {
        // The sample must always work for a first-time visitor, even when OpenAlex's
        // free allowance for their network is spent; their own files need the live lookups.
        if (!(isSample && e instanceof BuildError && (e.code === "budget" || e.code === "network"))) throw e;
        await loadPrebuiltSample(
          e.code === "budget" ? "OpenAlex's free daily allowance for your network is used up, so the live lookups did not run." : "OpenAlex could not be reached.",
        );
      }
      setProgress({ step: "Done", pct: 100 });
      navigate("/app");
    } catch (e) {
      setError(e instanceof BuildError ? e.message : `Something went wrong: ${(e as Error).message}`);
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  const trySample = async () => {
    setError(null);
    setReadError(null);
    try {
      const entries = await Promise.all(
        (Object.entries(SAMPLE.files) as [Kind, string][]).map(async ([k, url]) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`Could not download the sample ${k}.csv.`);
          return [k, { name: `${k}.csv (sample)`, text: await res.text() }] as const;
        }),
      );
      const loaded = Object.fromEntries(entries) as Record<Kind, Loaded>;
      setFiles(loaded);
      const s = { ...settings, name: SAMPLE.name, year: 2026 };
      setSettings(s);
      const papers = parsePapers(loaded.papers.text);
      const reviewers = parseReviewers(loaded.reviewers.text);
      const pairs = parsePairs(loaded.pairs.text, new Set(papers.rows.map((p) => p.ref)), new Set(reviewers.rows.map((r) => refKey(r.id))));
      await build({ papers, reviewers, pairs }, s, true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openSaved = async (f: File) => {
    setError(null);
    try {
      const data = JSON.parse(await readFile(f, 40_000_000));
      if (!isGraphFile(data)) throw new Error("This is not a Fair Reviewer committee file.");
      setProgress({ step: "Loading your saved committee", pct: 20 });
      await buildOwn({ ...data, meta: { ...data.meta, mode: "own" } }, (step, pct) => setProgress({ step: `Loading into Relate: ${step.toLowerCase()}`, pct: 20 + pct * 0.78 }));
      navigate("/app");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  useEffect(() => {
    if (sample > lastSample) {
      lastSample = sample;
      trySample();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample]);

  const ownReady = slots.own.status === "ready";

  return (
    <div>
      <PageHeader
        title="Your committee"
        description="For a conference, journal or grant panel whose reviewers and authors are researchers. Your files are read in this browser; only their ORCID iDs or OpenAlex ids are sent to OpenAlex, to find their publications."
        actions={
          <>
            <Button onClick={onGuide}>How it works</Button>
            <Button variant={ownReady ? "outline" : "primary"} onClick={trySample} disabled={building}>
              <Play size={14} /> Try the sample files
            </Button>
          </>
        }
      />

      <LoadedCommittee />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title={ownReady ? "Build a different committee" : "1. Add your files"}
              description="CSV files from Excel, Google Sheets or your conference system. People are identified by ORCID iD or OpenAlex author id."
              action={
                <div className="hidden shrink-0 gap-1 sm:flex">
                  {(Object.keys(TEMPLATES) as Kind[]).map((k) => (
                    <Button key={k} size="sm" variant="ghost" onClick={() => download(`${k}.csv`, TEMPLATES[k], "text/csv")}>
                      <Download size={13} /> {k}
                    </Button>
                  ))}
                </div>
              }
            />
            <CardBody className="space-y-3 pt-4">
              <FileSlot
                kind="papers"
                required
                label="One row per paper. Titles and abstracts are used only in this browser, for expertise matching."
                hint="paper_id, title, abstract, author_ids"
                file={files.papers}
                parsed={parsed.papers}
                onFile={(f) => setFile("papers", f)}
                onClear={() => setFiles(({ papers: _p, ...rest }) => rest)}
              />
              <FileSlot
                kind="reviewers"
                required
                label="One row per reviewer. declared_conflicts lists the people they declared, if you have that."
                hint="reviewer_id, name, declared_conflicts"
                file={files.reviewers}
                parsed={parsed.reviewers}
                onFile={(f) => setFile("reviewers", f)}
                onClear={() => setFiles(({ reviewers: _r, ...rest }) => rest)}
              />
              <FileSlot
                kind="pairs"
                label="What you already know per reviewer and paper. Adds the comparison with your current assignment, and the ring check when bids and scores are given."
                hint="reviewer_id, paper_id, bid, assigned, score, affinity"
                file={files.pairs}
                parsed={parsed.pairs}
                onFile={(f) => setFile("pairs", f)}
                onClear={() => setFiles(({ pairs: _x, ...rest }) => rest)}
              />
              {readError && <p className="text-sm text-conflict">{readError}</p>}
              <div className="flex flex-wrap gap-1 sm:hidden">
                {(Object.keys(TEMPLATES) as Kind[]).map((k) => (
                  <Button key={k} size="sm" onClick={() => download(`${k}.csv`, TEMPLATES[k], "text/csv")}>
                    <Download size={13} /> {k} template
                  </Button>
                ))}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={ownReady ? "Settings" : "2. Check the settings"} description="Time limits such as “co-authors in the last 5 years” count back from the conference year. You can change them later in the dashboard." />
            <CardBody className="grid gap-4 pt-4 sm:grid-cols-2">
              <Field label="Committee name">
                <input className={inputClass} placeholder="For example, ICML 2027 area chairs" maxLength={80} value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} />
              </Field>
              <Field label="Conference year">
                <input className={inputClass} type="number" min={2000} max={2100} value={settings.year} onChange={(e) => setSettings({ ...settings, year: Math.max(2000, Math.min(2100, Number(e.target.value) || settings.year)) })} />
              </Field>
              <Field label="Reviewers per paper">
                <input className={inputClass} type="number" min={1} max={10} value={settings.perPaper} onChange={(e) => setSettings({ ...settings, perPaper: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} />
              </Field>
              <Field label="Most papers per reviewer">
                <input className={inputClass} type="number" min={1} max={50} value={settings.load} onChange={(e) => setSettings({ ...settings, load: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} />
              </Field>
              {hasScores && (
                <Field label="Highest possible review score" hint="Scores are rescaled to 1–10, so the ring check (8 or more) works on any scale.">
                  <input className={inputClass} type="number" min={1} max={100} value={settings.scoreMax} onChange={(e) => setSettings({ ...settings, scoreMax: Math.max(1, Math.min(100, Number(e.target.value) || 10)) })} />
                </Field>
              )}
              <Field label="OpenAlex API key (optional)" hint="Raises the limit from 400 to 1,500 people. Kept in this tab and sent only to OpenAlex.">
                <input className={inputClass} type="password" autoComplete="off" placeholder="Free at openalex.org/settings/api" value={settings.apiKey} onChange={(e) => setSettings({ ...settings, apiKey: e.target.value.trim().slice(0, 80) })} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={ownReady ? "Build" : "3. Build the graph"} />
            <CardBody className="pt-4">
              {people > 0 && (
                <p className={cx("mb-3 text-sm", people > limit ? "text-conflict" : "text-muted-foreground")}>
                  {parsed.papers?.rows.length || 0} papers and {parsed.reviewers?.rows.length || 0} reviewers name {people} different people
                  {people > limit ? `; the limit is ${limit}${settings.apiKey ? "" : " without an OpenAlex API key"}.` : `. That is about ${people + Math.ceil(people / 50)} OpenAlex lookups.`}
                </p>
              )}
              {building ? (
                <div>
                  <div className="flex items-center gap-2 text-sm"><Spinner size={14} /> {progress.step}</div>
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-foreground transition-[width] duration-300" style={{ width: `${Math.max(3, progress.pct)}%` }} />
                  </div>
                  <Button size="sm" variant="ghost" className="mt-3" onClick={() => abort.current?.abort()} disabled={!abort.current}>Stop</Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" disabled={!ready} onClick={() => build()}>
                    <Upload size={15} /> Build the graph
                  </Button>
                  <Button variant="ghost" onClick={() => openInput.current?.click()}>
                    <FolderOpen size={15} /> Open a saved committee file
                  </Button>
                  <input ref={openInput} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) openSaved(f); e.target.value = ""; }} />
                  {!ready && !files.papers && !files.reviewers && <span className="text-[13px] text-muted-foreground">Add papers.csv and reviewers.csv first, or try the sample files.</span>}
                </div>
              )}
              {error && (
                <p className="mt-3 flex gap-1.5 rounded-lg border border-conflict/30 bg-conflict-soft px-3 py-2 text-sm text-conflict">
                  <CircleAlert size={15} className="mt-0.5 shrink-0" /> {error}
                </p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><LockKeyhole size={15} /> Where your data goes</span>} />
            <CardBody className="space-y-3 pt-3 text-[13.5px] leading-relaxed text-muted-foreground">
              <p><span className="font-medium text-foreground">Your files</span> are read in this browser and never uploaded.</p>
              <p><span className="font-medium text-foreground">OpenAlex</span> receives only ORCID iDs and OpenAlex ids, to look up public publication records.</p>
              <p><span className="font-medium text-foreground">The graph</span> is built and queried in this tab by Relate, and kept in this browser so it survives a reload. Remove it any time.</p>
              <p><span className="font-medium text-foreground">Ask the graph</span> sends your question and the facts it looks up to Cloudflare Workers AI (nothing is stored), or to your own AI provider if you add a key in Settings. Everything else works without it.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="File format" />
            <CardBody className="space-y-3 pt-3">
              <Disclosure summary="papers.csv">
                <ul className="space-y-1.5 text-[13px] text-muted-foreground">
                  <li><code className="font-mono text-foreground">paper_id</code> your id, used in exports</li>
                  <li><code className="font-mono text-foreground">title</code> required</li>
                  <li><code className="font-mono text-foreground">abstract</code> optional, improves expertise matching</li>
                  <li><code className="font-mono text-foreground">author_ids</code> ORCID iDs or OpenAlex ids, separated by ;</li>
                </ul>
              </Disclosure>
              <Disclosure summary="reviewers.csv">
                <ul className="space-y-1.5 text-[13px] text-muted-foreground">
                  <li><code className="font-mono text-foreground">reviewer_id</code> ORCID iD or OpenAlex id</li>
                  <li><code className="font-mono text-foreground">name</code> optional; OpenAlex's name is used otherwise</li>
                  <li><code className="font-mono text-foreground">declared_conflicts</code> optional ids, separated by ;</li>
                </ul>
              </Disclosure>
              <Disclosure summary="pairs.csv (optional)">
                <ul className="space-y-1.5 text-[13px] text-muted-foreground">
                  <li><code className="font-mono text-foreground">reviewer_id, paper_id</code> required</li>
                  <li><code className="font-mono text-foreground">bid</code> eager, willing, low or no (OpenReview's Very High … Very Low also work)</li>
                  <li><code className="font-mono text-foreground">assigned</code> yes if the reviewer is on the paper now</li>
                  <li><code className="font-mono text-foreground">score</code> their review score, if reviews are in</li>
                  <li><code className="font-mono text-foreground">affinity</code> your system's expertise-match score; replaces the built-in one</li>
                </ul>
              </Disclosure>
              <p className="text-[12.5px] text-muted-foreground">Limits: {LIMITS.papers} papers, {LIMITS.reviewers} reviewers, {LIMITS.people} people without a key. Publications from the last 8 years, up to 200 per person.</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
