import { useEffect, useState } from "react";
import { ArrowLeft, Archive, BookOpen, Check, Copy, Cpu, RotateCcw, Shield, Sparkles, Trash2, Volume2 } from "lucide-react";
import { apiFetch, type GuideStateResponse, type KnowledgeGraph } from "@/lib/api";
import { Logo } from "@/components/Logo";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type SettingsSection = "philosophy" | "voice" | "atlas" | "devices";

const EFFORT_OPTIONS = [
  { value: "__default__", label: "Default" },
  { value: "minimal", label: "minimal" },
  { value: "low", label: "low" },
  { value: "medium", label: "medium" },
  { value: "high", label: "high" },
  { value: "xhigh", label: "xhigh" },
];

export function SettingsPage({
  token,
  isSolo,
  companionName,
  graph,
  contextTokens,
  maxContextTokens,
  onBack,
  onGraphChange,
  onPreviewVoice,
}: {
  token: string;
  isSolo: boolean;
  companionName: string;
  graph: KnowledgeGraph;
  contextTokens: number;
  maxContextTokens: number;
  onBack: () => void;
  onGraphChange: (g: KnowledgeGraph) => void;
  onPreviewVoice: (voice: string, style?: string) => void;
}) {
  const [section, setSection] = useState<SettingsSection>("philosophy");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<GuideStateResponse | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Editable form state
  const [nudgeText, setNudgeText] = useState("");
  const [nudgeStream, setNudgeStream] = useState("__any__");
  const [preset, setPreset] = useState("constructionist");
  const [philYaml, setPhilYaml] = useState("");
  const [profileMd, setProfileMd] = useState("");
  const [voice, setVoice] = useState("Puck");
  const [voiceStyle, setVoiceStyle] = useState("");
  const [mainModel, setMainModel] = useState("");
  const [mainEffort, setMainEffort] = useState("__default__");
  const [builderModel, setBuilderModel] = useState("");
  const [builderEffort, setBuilderEffort] = useState("__default__");
  const [dailyMinutes, setDailyMinutes] = useState("0");
  const [quietHours, setQuietHours] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [kidSafe, setKidSafe] = useState(false);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((cur) => (cur === msg ? "" : cur)), 3000);
  };

  const runAction = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e: any) {
      flash(`Error: ${e?.message || "Request failed"}`);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500);
    } catch {
      flash("Error: Could not copy to clipboard");
    }
  };

  const loadGuideState = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<GuideStateResponse>("/api/guide/state", token);
      setData(res);
      setPreset(res.philosophy?.preset || "constructionist");
      setPhilYaml(res.philosophy?.yaml || "");
      setProfileMd(res.learner_profile || "");
      setVoice(res.voice?.current || "Puck");
      setVoiceStyle(res.voice?.style || "");
      setMainModel(res.models?.model || "");
      setMainEffort(res.models?.effort || "__default__");
      setBuilderModel(res.models?.builder_model || "");
      setBuilderEffort(res.models?.builder_effort || "__default__");
      setDailyMinutes(String(res.guardrails?.daily_minutes ?? 0));
      setQuietHours(res.guardrails?.quiet_hours || "");
      setTimezone(res.guardrails?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
      setKidSafe(Boolean(res.guardrails?.kid_safe));
    } catch (e: any) {
      flash(`Failed to load settings: ${e?.message || "Unknown error"}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGuideState();
  }, [token]);

  const navItems: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: "philosophy", label: "Philosophy", icon: <Sparkles className="h-4 w-4" /> },
    { id: "voice", label: "Voice & Models", icon: <Cpu className="h-4 w-4" /> },
    { id: "atlas", label: "Atlas & Memory", icon: <BookOpen className="h-4 w-4" /> },
    { id: "devices", label: "Devices & Rhythm", icon: <Shield className="h-4 w-4" /> },
  ];

  const streamOptions = [
    { value: "__any__", label: "Any stream" },
    ...(graph?.streams || []).map((s) => ({ value: s.id, label: `${s.emoji} ${s.title}` })),
  ];

  const presetOptions = (data?.presets || []).map((p) => ({
    value: p.id,
    label: p.description ? `${p.name} — ${p.description}` : p.name,
  }));

  const voiceOptions = (data?.voice?.available || []).map((v) => ({
    value: v,
    label: v,
  }));

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const setupToken = data?.setup_token || "";
  const setupLink = setupToken ? `${origin}/?token=${setupToken}` : origin;
  const safeName = companionName.replace(/"/g, "");
  const omarchyCmd = `omarchy-webapp-install "${safeName}" "${setupLink}" "${origin}/logo.svg"`;

  return (
    <div className="flex h-dvh flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            title="Back to Studio"
            aria-label="Back to Studio"
            className="flex items-center gap-2 shrink-0 rounded-lg p-1 -ml-1 hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <Logo size={24} />
          </button>
          <Button size="sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Studio</span>
          </Button>
          <h1 className="truncate text-base font-bold tracking-tight">
            {isSolo ? "Settings" : "Guide Studio"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {statusMsg && (
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold",
                statusMsg.startsWith("Error") || statusMsg.startsWith("Failed")
                  ? "bg-[color-mix(in_srgb,var(--coral)_14%,var(--surface))] text-[var(--coral)]"
                  : "bg-[var(--accent-soft)] text-[var(--accent)]",
              )}
            >
              {statusMsg}
            </span>
          )}
          <span className="hidden sm:inline-block rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono-code text-[11px] text-[var(--muted)]">
            {Math.round(contextTokens / 1000)}k / {Math.round(maxContextTokens / 1000)}k tok
          </span>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Sidebar (desktop) / Tab strip (mobile) */}
        <aside className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)] md:w-60 md:border-b-0 md:border-r">
          <nav className="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-3 no-scrollbar">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer",
                  section === item.id
                    ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                    : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]",
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-3xl space-y-6">
            {loading && !data ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
                Loading settings...
              </div>
            ) : (
              <>
                {section === "philosophy" && data && (
                  <>
                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div>
                        <h2 className="text-sm font-bold">Drop a Nudge Seed</h2>
                        <p className="text-xs text-[var(--muted)]">
                          Gentle curiosity hints {companionName} weaves in naturally when the moment fits.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          value={nudgeText}
                          onChange={(e) => setNudgeText(e.target.value)}
                          placeholder="e.g. Weave in orbital resonance or jazz voicings if it fits..."
                          className="flex-1"
                        />
                        <div className="w-full sm:w-48 shrink-0">
                          <Select value={nudgeStream} onValueChange={setNudgeStream} options={streamOptions} />
                        </div>
                        <Button
                          variant="primary"
                          onClick={() =>
                            void runAction(async () => {
                              if (!nudgeText.trim()) return;
                              const res = await apiFetch<{ nudge_seeds: string }>("/api/guide/nudge", token, {
                                method: "POST",
                                body: JSON.stringify({
                                  seed: nudgeText.trim(),
                                  ...(nudgeStream !== "__any__" ? { stream: nudgeStream } : {}),
                                }),
                              });
                              setData({ ...data, nudge_seeds: res.nudge_seeds });
                              setNudgeText("");
                              flash("Nudge seed added");
                            })
                          }
                        >
                          Add
                        </Button>
                      </div>
                      <pre className="max-h-40 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono-code text-xs whitespace-pre-wrap">
                        {data.nudge_seeds || "(no nudge seeds yet)"}
                      </pre>
                    </section>

                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div>
                        <h2 className="text-sm font-bold">Learning Philosophy</h2>
                        <p className="text-xs text-[var(--muted)]">
                          Start from a preset or customize the YAML dials directly.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="min-w-0 flex-1">
                          <Select value={preset} onValueChange={setPreset} options={presetOptions} />
                        </div>
                        <Button
                          onClick={() =>
                            void runAction(async () => {
                              const res = await apiFetch<{ yaml?: string; philosophy?: { yaml?: string } }>(
                                "/api/guide/philosophy",
                                token,
                                { method: "POST", body: JSON.stringify({ preset }) },
                              );
                              setPhilYaml(res.yaml ?? res.philosophy?.yaml ?? "");
                              flash("Preset loaded");
                            })
                          }
                        >
                          Load Preset
                        </Button>
                      </div>
                      <Textarea
                        rows={9}
                        value={philYaml}
                        onChange={(e) => setPhilYaml(e.target.value)}
                        className="font-mono-code text-xs"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[var(--muted)]">
                          Tip: You can also just ask {companionName} in chat to adjust how it teaches.
                        </span>
                        <Button
                          variant="primary"
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch("/api/guide/philosophy", token, {
                                method: "POST",
                                body: JSON.stringify({ yaml: philYaml }),
                              });
                              flash("Philosophy saved");
                            })
                          }
                        >
                          Save Philosophy
                        </Button>
                      </div>
                    </section>

                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div>
                        <h2 className="text-sm font-bold">How They Learn Best (learner_profile.md)</h2>
                      </div>
                      <Textarea
                        rows={6}
                        value={profileMd}
                        onChange={(e) => setProfileMd(e.target.value)}
                        className="font-mono-code text-xs"
                      />
                      <div className="flex justify-end">
                        <Button
                          variant="primary"
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch("/api/guide/profile", token, {
                                method: "POST",
                                body: JSON.stringify({ learner_profile: profileMd }),
                              });
                              flash("Profile saved");
                            })
                          }
                        >
                          Save Profile
                        </Button>
                      </div>
                    </section>
                  </>
                )}

                {section === "voice" && data && (
                  <>
                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div>
                        <h2 className="text-sm font-bold">Companion Voice (Gemini TTS)</h2>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="min-w-0 flex-1">
                          <Select value={voice} onValueChange={setVoice} options={voiceOptions} />
                        </div>
                        <div className="flex gap-2">
                          <Button onClick={() => onPreviewVoice(voice, voiceStyle)}>
                            <Volume2 className="h-4 w-4" />
                            Preview
                          </Button>
                          <Button
                            variant="primary"
                            onClick={() =>
                              void runAction(async () => {
                                await apiFetch("/api/guide/voice", token, {
                                  method: "POST",
                                  body: JSON.stringify({ voice, voice_style: voiceStyle }),
                                });
                                flash("Voice saved");
                              })
                            }
                          >
                            Save Voice
                          </Button>
                        </div>
                      </div>
                      <Input
                        value={voiceStyle}
                        onChange={(e) => setVoiceStyle(e.target.value)}
                        placeholder="Delivery style (optional, e.g. Warm, curious, lively conversational pace)"
                      />
                      <p className="text-xs text-[var(--muted)]">
                        Want to compare voices quickly? Browse pre-rendered samples at{" "}
                        <a
                          href="https://kukai.school/voices"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[var(--accent)] hover:underline"
                        >
                          kukai.school/voices ↗
                        </a>{" "}
                        — or just tell {companionName} which voice to switch to.
                      </p>
                    </section>

                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div>
                        <h2 className="text-sm font-bold">Brain Models & Effort (Antigravity)</h2>
                        <p className="text-xs text-[var(--muted)]">
                          Choose the fast conversational driver and the heavy builder model.
                        </p>
                      </div>
                      <datalist id="modelPresets">
                        <option value="gemini-4-hydrogen-low" />
                        <option value="gemini-4-hydrogen-medium" />
                        <option value="gemini-4-hydrogen-high" />
                        <option value="gemini-helium" />
                        <option value="gemini-4-neon-medium" />
                        <option value="gemini-4-neon-low" />
                      </datalist>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs text-[var(--muted)]">
                          <span className="font-semibold text-[var(--text)]">Main Companion Model</span>
                          <Input
                            list="modelPresets"
                            value={mainModel}
                            onChange={(e) => setMainModel(e.target.value)}
                            placeholder="gemini-4-hydrogen-low"
                          />
                        </label>
                        <div className="space-y-1 text-xs text-[var(--muted)]">
                          <span className="block font-semibold text-[var(--text)]">Main Effort</span>
                          <Select value={mainEffort} onValueChange={setMainEffort} options={EFFORT_OPTIONS} />
                        </div>
                        <label className="space-y-1 text-xs text-[var(--muted)]">
                          <span className="font-semibold text-[var(--text)]">Builder Model</span>
                          <Input
                            list="modelPresets"
                            value={builderModel}
                            onChange={(e) => setBuilderModel(e.target.value)}
                            placeholder="gemini-4-neon-medium"
                          />
                        </label>
                        <div className="space-y-1 text-xs text-[var(--muted)]">
                          <span className="block font-semibold text-[var(--text)]">Builder Effort</span>
                          <Select value={builderEffort} onValueChange={setBuilderEffort} options={EFFORT_OPTIONS} />
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <Button
                          variant="primary"
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch("/api/guide/model", token, {
                                method: "POST",
                                body: JSON.stringify({
                                  model: mainModel.trim(),
                                  effort: mainEffort === "__default__" ? "" : mainEffort,
                                  builder_model: builderModel.trim(),
                                  builder_effort: builderEffort === "__default__" ? "" : builderEffort,
                                }),
                              });
                              flash("Models saved");
                            })
                          }
                        >
                          Save Models
                        </Button>
                      </div>
                    </section>
                  </>
                )}

                {section === "atlas" && data && (
                  <>
                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-sm font-bold">Manage Learning Streams</h2>
                          <p className="text-xs text-[var(--muted)]">
                            Park streams to hide them from active focus, or delete test/accidental streams.
                          </p>
                        </div>
                      </div>
                      {(graph.streams || []).length === 0 ? (
                        <p className="text-xs text-[var(--muted)]">No streams yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {graph.streams.map((s) => {
                            const isResting = s.status === "resting";
                            return (
                              <div
                                key={s.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span>{s.emoji}</span>
                                  <span className="truncate text-sm font-semibold">{s.title}</span>
                                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                                    {isResting ? "Resting" : "Active"}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      void runAction(async () => {
                                        const res = await apiFetch<{ graph: KnowledgeGraph }>("/api/stream/status", token, {
                                          method: "POST",
                                          body: JSON.stringify({ id: s.id, status: isResting ? "active" : "resting" }),
                                        });
                                        onGraphChange(res.graph);
                                        flash(isResting ? `Resumed ${s.title}` : `Parked ${s.title}`);
                                      })
                                    }
                                  >
                                    {isResting ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                                    {isResting ? "Resume" : "Park"}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    aria-label={`Delete stream ${s.title}`}
                                    onClick={() =>
                                      void runAction(async () => {
                                        if (!confirm(`Delete stream "${s.title}" and its nodes?`)) return;
                                        const res = await apiFetch<{ graph: KnowledgeGraph }>("/api/guide/stream/delete", token, {
                                          method: "POST",
                                          body: JSON.stringify({ id: s.id }),
                                        });
                                        onGraphChange(res.graph);
                                        flash(`Deleted ${s.title}`);
                                      })
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-bold">Learner Memory & Recent Digests</h2>
                        <Button
                          size="sm"
                          onClick={() =>
                            void runAction(async () => {
                              flash("Reflecting...");
                              await apiFetch("/api/guide/reflect", token, { method: "POST" });
                              await loadGuideState();
                              flash("Digest updated");
                            })
                          }
                        >
                          Run Reflection Now
                        </Button>
                      </div>
                      <div>
                        <div className="mb-1 text-xs font-semibold text-[var(--muted)]">MEMORY.md</div>
                        <pre className="max-h-48 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono-code text-xs whitespace-pre-wrap">
                          {data.memory || "(empty)"}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 text-xs font-semibold text-[var(--muted)]">Recent Digests</div>
                        <pre className="max-h-48 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono-code text-xs whitespace-pre-wrap">
                          {data.digests || "(No digests yet — runs automatically after sessions or click Run Reflection Now.)"}
                        </pre>
                      </div>
                    </section>
                  </>
                )}

                {section === "devices" && data && (
                  <>
                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div>
                        <h2 className="text-sm font-bold">
                          {isSolo ? "Open on Your Other Devices" : "Learner Device Setup"}
                        </h2>
                        <p className="text-xs text-[var(--muted)]">
                          {isSolo
                            ? "Open this link once on your phone, tablet, or another laptop — it saves your token automatically and strips it from the URL."
                            : "Open this link once on the learner's laptop or tablet — it saves their token automatically and strips it from the URL."}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2">
                        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono-code text-xs no-scrollbar">
                          {setupLink}
                        </code>
                        <Button size="sm" variant="primary" onClick={() => void copyText("link", setupLink)}>
                          {copiedKey === "link" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedKey === "link" ? "Copied!" : "Copy link"}
                        </Button>
                      </div>
                      <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2">
                        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono-code text-xs no-scrollbar">
                          {omarchyCmd}
                        </code>
                        <Button size="sm" onClick={() => void copyText("cmd", omarchyCmd)}>
                          {copiedKey === "cmd" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedKey === "cmd" ? "Copied!" : "Copy"}
                        </Button>
                      </div>
                      <div className="space-y-1 pt-1 text-xs text-[var(--muted)] leading-relaxed">
                        <p>
                          <strong className="text-[var(--text)]">iPad / iPhone:</strong> Open in Safari → Share →{" "}
                          <em>Add to Home Screen</em>.
                        </p>
                        <p>
                          <strong className="text-[var(--text)]">macOS / Chrome:</strong> Menu → <em>Install {companionName} Studio</em>.
                        </p>
                      </div>
                    </section>

                    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-bold">Rhythm & Guardrails</h2>
                          <p className="text-xs text-[var(--muted)]">
                            Off by default. 0 minutes or blank quiet hours disables limits.
                          </p>
                        </div>
                        <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono-code text-[11px] text-[var(--muted)]">
                          Today: {data.today_minutes ?? 0}
                          {data.guardrails?.daily_minutes ? ` / ${data.guardrails.daily_minutes}` : ""} min
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs text-[var(--muted)]">
                          <span className="font-semibold text-[var(--text)]">Daily Limit (minutes)</span>
                          <Input
                            type="number"
                            min={0}
                            max={600}
                            value={dailyMinutes}
                            onChange={(e) => setDailyMinutes(e.target.value)}
                          />
                        </label>
                        <label className="space-y-1 text-xs text-[var(--muted)]">
                          <span className="font-semibold text-[var(--text)]">Quiet Hours (e.g. 21:00-07:00)</span>
                          <Input
                            value={quietHours}
                            onChange={(e) => setQuietHours(e.target.value)}
                            placeholder="Off"
                          />
                        </label>
                      </div>
                      <div className="space-y-1 text-xs text-[var(--muted)]">
                        <span className="font-semibold text-[var(--text)]">Timezone (IANA)</span>
                        <div className="flex gap-2">
                          <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="flex-1" />
                          <Button
                            onClick={() => setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")}
                          >
                            Detect
                          </Button>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={kidSafe}
                          onChange={(e) => setKidSafe(e.target.checked)}
                          className="h-4 w-4 rounded border border-[var(--border)] accent-[var(--accent)]"
                        />
                        <span>Enable kid-safe guardrails</span>
                      </label>
                      <div className="flex justify-end">
                        <Button
                          variant="primary"
                          onClick={() =>
                            void runAction(async () => {
                              const res = await apiFetch<{
                                guardrails?: GuideStateResponse["guardrails"];
                                today_minutes?: number;
                              }>("/api/guide/guardrails", token, {
                                method: "POST",
                                body: JSON.stringify({
                                  daily_minutes: Number(dailyMinutes || 0),
                                  quiet_hours: quietHours.trim(),
                                  timezone: timezone.trim(),
                                  kid_safe: kidSafe,
                                }),
                              });
                              setData({
                                ...data,
                                guardrails: res.guardrails ?? data.guardrails,
                                today_minutes: res.today_minutes ?? data.today_minutes,
                              });
                              flash("Guardrails saved");
                            })
                          }
                        >
                          Save Guardrails
                        </Button>
                      </div>
                    </section>
                  </>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
