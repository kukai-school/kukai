import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Moon, MoreHorizontal, Settings, Square, Sun, Volume2, VolumeX } from "lucide-react";
import {
  apiFetch,
  type CanvasState,
  type ChatMessage,
  type KnowledgeGraph,
  type ProjectItem,
  type Role,
  type StudioStateResponse,
} from "@/lib/api";
import { cn, formatStepLabel } from "@/lib/utils";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
} from "@/components/ui/primitives";
import { Logo } from "@/components/Logo";
import { CanvasStage } from "@/components/CanvasStage";
import { AtlasView } from "@/components/AtlasView";
import { WorkshopView } from "@/components/WorkshopView";
import { ChatPanel } from "@/components/ChatPanel";
import { SettingsPage } from "@/components/SettingsPage";

const TOKEN_KEY = "kukai_token";
const VOICE_KEY = "kukai_voice";
const THEME_KEY = "kukai_theme";

type TabId = "canvas" | "atlas" | "workshop";
type StatusTone = "idle" | "live" | "busy" | "listening";

export function App() {
  const [token, setToken] = useState<string>(() => {
    const urlTok = new URLSearchParams(window.location.search).get("token");
    if (urlTok) {
      localStorage.setItem(TOKEN_KEY, urlTok);
      window.history.replaceState({}, "", window.location.pathname);
      return urlTok;
    }
    return localStorage.getItem(TOKEN_KEY) || "";
  });
  const [tokenInput, setTokenInput] = useState("");
  const [needsAuth, setNeedsAuth] = useState(!token);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => localStorage.getItem(VOICE_KEY) !== "0");
  const [page, setPage] = useState<"studio" | "settings">("studio");
  const [activeTab, setActiveTab] = useState<TabId>("canvas");
  const [focusMode, setFocusMode] = useState(false);

  // Studio state
  const [role, setRole] = useState<Role>("learner");
  const [isSolo, setIsSolo] = useState(false);
  const [companionName, setCompanionName] = useState("Kūkai");
  const [learnerName, setLearnerName] = useState("Learner");
  const [guides, setGuides] = useState<Array<{ id: string; name: string; role: string }>>([]);
  const [senderId, setSenderId] = useState("learner");

  const [canvas, setCanvas] = useState<CanvasState>({ kind: "empty", title: "" });
  const [graph, setGraph] = useState<KnowledgeGraph>({
    version: 1,
    streams: [],
    nodes: [],
    edges: [],
    updated_at: "",
  });
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [contextTokens, setContextTokens] = useState(0);
  const [maxContextTokens, setMaxContextTokens] = useState(120000);

  // Chat & Working state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [statusText, setStatusText] = useState("Connecting...");
  const [statusTone, setStatusTone] = useState<StatusTone>("idle");
  const [workingLabel, setWorkingLabel] = useState<string | null>(null);
  const [workingStartedAt, setWorkingStartedAt] = useState<number | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [micRingPx, setMicRingPx] = useState(6);

  const latestCanvasStateRef = useRef<Record<string, unknown> | string | null>(null);
  const streamingIdRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const statusRef = useRef(statusText);
  statusRef.current = statusText;

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    const meta = document.getElementById("themeColorMeta");
    if (meta) meta.setAttribute("content", theme === "dark" ? "#111114" : "#F6F6F3");
  }, [theme]);

  // Listen for live Canvas state bridge messages
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "kukai:state" && e.data.state !== undefined) {
        latestCanvasStateRef.current = e.data.state;
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const speakText = useCallback(
    async (text: string, overrideVoice?: string, overrideStyle?: string) => {
      if (!voiceEnabled && !overrideVoice) return;
      if (!text.trim()) return;
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            text,
            ...(overrideVoice ? { voice: overrideVoice } : {}),
            ...(overrideStyle ? { style: overrideStyle } : {}),
          }),
        });
        if (!res.ok) return;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current = null;
        }
        const audio = new Audio(url);
        audioRef.current = audio;
        setStatusText("Speaking...");
        setStatusTone("busy");
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (statusRef.current === "Speaking...") {
            setStatusText("Ready");
            setStatusTone("live");
          }
        };
        await audio.play().catch(() => {});
      } catch {}
    },
    [token, voiceEnabled],
  );

  // Connect state + SSE
  useEffect(() => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    let cancelled = false;
    let es: EventSource | null = null;

    const init = async () => {
      try {
        const state = await apiFetch<StudioStateResponse>("/api/state", token);
        if (cancelled) return;
        setNeedsAuth(false);
        setRole(state.role);
        setIsSolo(Boolean(state.is_solo));
        setCompanionName(state.companion?.name || "Kūkai");
        setLearnerName(state.learner?.name || "Learner");
        setGuides(state.guides || []);
        setCanvas(state.canvas || { kind: "empty", title: "" });
        setGraph(state.graph || { version: 1, streams: [], nodes: [], edges: [], updated_at: "" });
        setProjects(state.projects || []);
        setContextTokens(state.session?.context_tokens || 0);
        setMaxContextTokens(state.session?.max_context || 120000);
        document.title = `${state.companion?.name || "Kūkai"} Studio`;

        es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
        es.onopen = () => {
          setStatusText("Ready");
          setStatusTone("live");
        };
        es.onerror = () => {
          setStatusText("Reconnecting...");
          setStatusTone("idle");
        };
        es.onmessage = (ev) => {
          const data = JSON.parse(ev.data);
          if (data.type === "turn_start") {
            setStatusText("Thinking...");
            setStatusTone("busy");
            setWorkingLabel("Thinking...");
            setWorkingStartedAt(Date.now());
            streamingIdRef.current = null;
            setMessages((prev) => [
              ...prev,
              { id: `u-${Date.now()}-${Math.random()}`, role: "user", sender: data.sender || "You", text: data.message },
            ]);
          } else if (data.type === "status") {
            const label = data.text || "Working...";
            setStatusText(label);
            setStatusTone("busy");
            setWorkingLabel(label);
          } else if (data.type === "speak") {
            if (data.text) {
              setStatusText(data.text);
              setStatusTone("busy");
              setWorkingLabel(data.text);
              void speakText(data.text);
            }
          } else if (data.type === "step") {
            if (data.state === "ACTIVE" && data.step_type !== "agent_response") {
              const friendly = formatStepLabel(data.step_type);
              setStatusText(friendly);
              setStatusTone("busy");
              setWorkingLabel(friendly);
            }
          } else if (data.type === "delta") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            setMessages((prev) => {
              const sid = streamingIdRef.current;
              if (!sid) {
                const newId = `b-${Date.now()}-${Math.random()}`;
                streamingIdRef.current = newId;
                return [...prev, { id: newId, role: "bot", sender: state.companion?.name || "Kūkai", text: data.text }];
              }
              return prev.map((m) => (m.id === sid ? { ...m, text: m.text + data.text } : m));
            });
          } else if (data.type === "canvas") {
            setCanvas(data.canvas);
            latestCanvasStateRef.current = null;
            if (data.projects) setProjects(data.projects);
            setActiveTab("canvas");
          } else if (data.type === "graph") {
            setGraph(data.graph);
          } else if (data.type === "reply") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            const sid = streamingIdRef.current;
            streamingIdRef.current = null;
            if (data.text) {
              setMessages((prev) => {
                if (sid) return prev.map((m) => (m.id === sid ? { ...m, text: data.text } : m));
                return [...prev, { id: `b-${Date.now()}`, role: "bot", sender: state.companion?.name || "Kūkai", text: data.text }];
              });
              void speakText(data.text);
            }
            setStatusText("Ready");
            setStatusTone("live");
            if (data.projects) setProjects(data.projects);
            if (data.graph) setGraph(data.graph);
            if (typeof data.context_tokens === "number") setContextTokens(data.context_tokens);
          } else if (data.type === "stopped") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            streamingIdRef.current = null;
            setStatusText("Ready");
            setStatusTone("live");
          } else if (data.type === "error") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            streamingIdRef.current = null;
            setMessages((prev) => [
              ...prev,
              { id: `e-${Date.now()}`, role: "bot", sender: "Error", text: data.error || "Something went wrong" },
            ]);
            setStatusText("Ready");
            setStatusTone("live");
          }
        };
      } catch {
        if (!cancelled) setNeedsAuth(true);
      }
    };

    void init();
    return () => {
      cancelled = true;
      if (es) es.close();
    };
  }, [token, speakText]);

  const sendChat = useCallback(
    async (text: string, streamId?: string) => {
      if (!text.trim()) return;
      try {
        await apiFetch("/api/chat", token, {
          method: "POST",
          body: JSON.stringify({
            message: text.trim(),
            sender: role === "guide" ? senderId : "learner",
            ...(streamId ? { stream: streamId } : {}),
            ...(latestCanvasStateRef.current !== null ? { canvas_state: latestCanvasStateRef.current } : {}),
          }),
        });
      } catch (e: any) {
        setMessages((prev) => [...prev, { id: `e-${Date.now()}`, role: "bot", sender: "Error", text: e.message }]);
      }
    },
    [token, role, senderId],
  );

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recStreamRef.current) {
      recStreamRef.current.getTracks().forEach((t) => t.stop());
      recStreamRef.current = null;
    }
    setIsRecording(false);
    setMicRingPx(6);
  }, []);

  const toggleMic = useCallback(async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;

      // Audio level ring
      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const d = (buf[i] - 128) / 128;
            sum += d * d;
          }
          const rms = Math.sqrt(sum / buf.length);
          setMicRingPx(Math.round(5 + Math.min(rms * 55, 16)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {}

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 500) {
          setStatusText("Ready");
          setStatusTone("live");
          return;
        }
        setStatusText("Transcribing...");
        setStatusTone("busy");
        try {
          const fd = new FormData();
          fd.append("audio", blob, "voice.webm");
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { authorization: `Bearer ${token}` },
            body: fd,
          });
          const data = await res.json();
          if (data.text) {
            await sendChat(data.text);
          } else {
            setStatusText("Ready");
            setStatusTone("live");
          }
        } catch {
          setStatusText("Ready");
          setStatusTone("live");
        }
      };

      rec.start();
      setIsRecording(true);
      setStatusText("Listening...");
      setStatusTone("listening");
    } catch (e: any) {
      stopRecording();
      alert(`Microphone access denied: ${e.message}`);
    }
  }, [isRecording, stopRecording, token, sendChat]);

  // Spacebar to toggle voice when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (needsAuth || page === "settings") return;
        e.preventDefault();
        void toggleMic();
      } else if (e.key === "Escape" && focusMode) {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleMic, needsAuth, page, focusMode]);

  if (page === "settings") {
    return (
      <SettingsPage
        token={token}
        isSolo={isSolo}
        graph={graph}
        contextTokens={contextTokens}
        maxContextTokens={maxContextTokens}
        onBack={() => setPage("studio")}
        onGraphChange={setGraph}
        onPreviewVoice={(v, style) => void speakText(`Hi! I'm ${companionName}, ready to explore with you.`, v, style)}
      />
    );
  }

  const shareUrl = canvas?.shareable && canvas?.url ? canvas.url : "";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Header */}
      <header className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-2.5 sm:px-3.5 min-w-0">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <Logo size={28} />
            <span className="text-[15px] sm:text-[16px] font-bold tracking-tight">{companionName}</span>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium whitespace-nowrap max-w-[140px] sm:max-w-[240px] truncate transition-colors",
              statusTone === "live" &&
                "border-[color-mix(in_srgb,var(--mint)_42%,var(--border))] bg-[color-mix(in_srgb,var(--mint)_8%,var(--surface))] text-[var(--text)]",
              statusTone === "busy" &&
                "border-[color-mix(in_srgb,var(--accent)_50%,var(--border))] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold",
              statusTone === "listening" &&
                "border-[color-mix(in_srgb,var(--coral)_50%,var(--border))] bg-[color-mix(in_srgb,var(--coral)_10%,var(--surface))] text-[var(--coral)] font-semibold",
              statusTone === "idle" && "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 shrink-0 rounded-full",
                statusTone === "live" && "bg-[var(--mint)]",
                statusTone === "busy" && "bg-[var(--accent)] animate-kukai-pulse",
                statusTone === "listening" && "bg-[var(--coral)] animate-kukai-pulse",
                statusTone === "idle" && "bg-[var(--muted)]",
              )}
            />
            <span className="truncate">{statusText}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {workingLabel && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => void apiFetch("/api/stop", token, { method: "POST" })}
              title="Stop current turn"
            >
              <Square className="h-3 w-3 fill-current" />
              <span className="hidden sm:inline">Stop</span>
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              localStorage.setItem(VOICE_KEY, next ? "1" : "0");
            }}
            title="Auto-play spoken replies"
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[var(--muted)]" />}
            <span className="hidden sm:inline">{voiceEnabled ? "Voice: ON" : "Voice: OFF"}</span>
          </Button>
          <Button
            size="icon"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            title="Switch Light / Dark theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {role === "guide" && (
            <Button size="sm" onClick={() => setPage("settings")} title="Settings & Philosophy">
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">{isSolo ? "Settings" : "Guide"}</span>
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" title="More actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onSelect={async () => {
                  await apiFetch("/api/session/reset", token, { method: "POST" });
                  setMessages([]);
                  setContextTokens(0);
                }}
              >
                New chat
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setNeedsAuth(true)}>Switch token</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Main Split Studio */}
      <main
        className={cn(
          "grid min-h-0 min-w-0 flex-1",
          focusMode
            ? "grid-cols-1 grid-rows-1"
            : "grid-cols-1 grid-rows-[46%_54%] md:grid-cols-[1.35fr_1fr] md:grid-rows-1",
        )}
      >
        {/* Left Stage (Canvas / Atlas / Workshop) */}
        <section
          className={cn(
            "flex min-h-0 min-w-0 flex-col bg-[var(--stage-bg)]",
            !focusMode && "border-b md:border-b-0 md:border-r border-[var(--border)]",
          )}
        >
          {/* Stage Tabs */}
          <div className="flex h-[46px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3">
            <div className="flex items-center gap-1.5 min-w-0">
              {(["canvas", "atlas", "workshop"] as TabId[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[12.5px] font-medium capitalize transition-colors cursor-pointer",
                    activeTab === tab
                      ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                      : "border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]",
                  )}
                >
                  {tab}
                </button>
              ))}
              {activeTab === "canvas" && canvas?.title && (
                <span className="ml-1.5 truncate text-xs text-[var(--muted)]">{canvas.title}</span>
              )}
            </div>

            {activeTab === "canvas" && shareUrl && (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      setCopiedShare(true);
                      setTimeout(() => setCopiedShare(false), 1500);
                    } catch {}
                  }}
                >
                  {copiedShare ? <Check className="h-3.5 w-3.5 text-[var(--mint)]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{copiedShare ? "Copied" : "Share"}</span>
                </Button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          {/* Stage Body */}
          <div className="min-h-0 flex-1 overflow-hidden">
            {activeTab === "canvas" && (
              <CanvasStage
                canvas={canvas}
                graph={graph}
                companionName={companionName}
                token={token}
                isBusy={Boolean(workingLabel)}
                isRecording={isRecording}
                micRingPx={micRingPx}
                statusText={statusText}
                focusMode={focusMode}
                onToggleFocus={setFocusMode}
                onToggleMic={() => void toggleMic()}
                onSendPrompt={(prompt, streamId) => void sendChat(prompt, streamId)}
              />
            )}
            {activeTab === "atlas" && (
              <AtlasView
                graph={graph}
                companionName={companionName}
                onExplore={(prompt, streamId) => {
                  setActiveTab("canvas");
                  void sendChat(prompt, streamId);
                }}
                onSetStreamStatus={async (id, status) => {
                  const res = await apiFetch<{ graph: KnowledgeGraph }>("/api/stream/status", token, {
                    method: "POST",
                    body: JSON.stringify({ id, status }),
                  });
                  setGraph(res.graph);
                }}
              />
            )}
            {activeTab === "workshop" && (
              <WorkshopView
                projects={projects}
                companionName={companionName}
                onOpenProject={(p) => {
                  setCanvas({ kind: "url", title: p.title || p.slug, url: p.url, shareable: true });
                  setActiveTab("canvas");
                }}
              />
            )}
          </div>
        </section>

        {/* Right Column: Chat & Voice */}
        {!focusMode && (
          <ChatPanel
            messages={messages}
            workingLabel={workingLabel}
            workingStartedAt={workingStartedAt}
            companionName={companionName}
            role={role}
            learnerName={learnerName}
            guides={guides}
            senderId={senderId}
            onSenderChange={setSenderId}
            isRecording={isRecording}
            micRingPx={micRingPx}
            onToggleMic={() => void toggleMic()}
            onSend={(text) => void sendChat(text)}
          />
        )}
      </main>

      {/* Token Auth Modal */}
      {needsAuth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const next = tokenInput.trim();
              if (!next) return;
              localStorage.setItem(TOKEN_KEY, next);
              setToken(next);
              setNeedsAuth(false);
            }}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl"
          >
            <div className="flex items-center gap-2">
              <Logo size={24} />
              <strong className="text-sm font-bold">Kūkai API Token</strong>
            </div>
            <Input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste your API token"
              autoComplete="off"
              autoFocus
            />
            <Button type="submit" variant="primary" className="w-full">
              Connect
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
