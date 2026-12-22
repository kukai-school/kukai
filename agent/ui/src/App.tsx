import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Moon, MoreHorizontal, Plus, RefreshCw, Settings, Square, Sun, Volume2, VolumeX, X } from "lucide-react";
import {
  ApiError,
  apiFetch,
  type CanvasState,
  type ChatMessage,
  type KnowledgeGraph,
  type KnowledgeNode,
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

function pickAudioMime(): string {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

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

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(VOICE_KEY);
    return saved !== "0" && saved !== "off";
  });
  const [page, setPage] = useState<"studio" | "settings">("studio");
  const [activeTab, setActiveTab] = useState<TabId>("canvas");
  const [focusMode, setFocusMode] = useState(false);

  // Studio state
  const [role, setRole] = useState<Role>("learner");
  const [isSolo, setIsSolo] = useState(false);
  const [companionName, setCompanionName] = useState("Kūkai");
  const [learnerId, setLearnerId] = useState("learner");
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

  // Voice recording & playback state
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micRingPx, setMicRingPx] = useState(6);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const initialUiVersionRef = useRef<string | null>(null);
  const canvasKindRef = useRef(canvas.kind);
  canvasKindRef.current = canvas.kind;
  const messagesLenRef = useRef(messages.length);
  messagesLenRef.current = messages.length;
  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;
  const pageRef = useRef(page);
  pageRef.current = page;

  const latestCanvasStateRef = useRef<Record<string, unknown> | string | null>(null);
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const companionNameRef = useRef(companionName);
  companionNameRef.current = companionName;
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const streamingIdRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const speechQueueRef = useRef<string[]>([]);
  const speakingNowRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const statusRef = useRef(statusText);
  statusRef.current = statusText;
  const workingLabelRef = useRef<string | null>(workingLabel);
  workingLabelRef.current = workingLabel;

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

  const stopSpeech = useCallback(() => {
    speechQueueRef.current.length = 0;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    speakingNowRef.current = false;
    setIsSpeaking(false);
    if (!workingLabelRef.current && !streamingIdRef.current) {
      setStatusText("Ready");
      setStatusTone("live");
    }
  }, []);

  const drainSpeechQueue = useCallback(async () => {
    if (speakingNowRef.current || !voiceEnabledRef.current || speechQueueRef.current.length === 0) return;
    speakingNowRef.current = true;
    setIsSpeaking(true);
    const text = speechQueueRef.current.shift()!;
    const ctrl = new AbortController();
    ttsAbortRef.current = ctrl;
    try {
      setStatusText("Speaking...");
      setStatusTone("busy");
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error("TTS failed");
      const blob = await res.blob();
      if (!voiceEnabledRef.current || ctrl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      await new Promise<void>((resolve) => {
        const audio = new Audio(url);
        audioRef.current = audio;
        const done = () => {
          if (audioUrlRef.current === url) {
            URL.revokeObjectURL(url);
            audioUrlRef.current = null;
          }
          if (audioRef.current === audio) audioRef.current = null;
          resolve();
        };
        audio.onended = done;
        audio.onerror = done;
        audio.play().catch(done);
      });
    } catch {
      // Ignore abort or TTS playback failure so UI stays responsive
    } finally {
      if (ttsAbortRef.current === ctrl) ttsAbortRef.current = null;
      speakingNowRef.current = false;
      if (speechQueueRef.current.length > 0 && voiceEnabledRef.current && !ctrl.signal.aborted) {
        void drainSpeechQueue();
      } else {
        setIsSpeaking(false);
        if (!workingLabelRef.current && !streamingIdRef.current && statusRef.current === "Speaking...") {
          setStatusText("Ready");
          setStatusTone("live");
        }
      }
    }
  }, [token]);

  const speakText = useCallback(
    (text: string) => {
      if (!voiceEnabledRef.current || !text.trim() || document.hidden) return;
      speechQueueRef.current.push(text);
      void drainSpeechQueue();
    },
    [drainSpeechQueue],
  );

  const speakTextRef = useRef(speakText);
  speakTextRef.current = speakText;

  const previewVoice = useCallback(
    async (voice: string, style?: string) => {
      stopSpeech();
      const ctrl = new AbortController();
      ttsAbortRef.current = ctrl;
      setIsSpeaking(true);
      const text = `Hi! I'm ${companionNameRef.current}, ready to build and explore with you.`;
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            text,
            voice,
            ...(style !== undefined ? { voice_style: style } : {}),
          }),
          signal: ctrl.signal,
        });
        if (!res.ok || ctrl.signal.aborted) return;
        const blob = await res.blob();
        if (ctrl.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        await new Promise<void>((resolve) => {
          const audio = new Audio(url);
          audioRef.current = audio;
          const done = () => {
            if (audioUrlRef.current === url) {
              URL.revokeObjectURL(url);
              audioUrlRef.current = null;
            }
            if (audioRef.current === audio) audioRef.current = null;
            resolve();
          };
          audio.onended = done;
          audio.onerror = done;
          audio.play().catch(done);
        });
      } catch {
        // Ignore abort / playback failure
      } finally {
        if (ttsAbortRef.current === ctrl) {
          ttsAbortRef.current = null;
          setIsSpeaking(false);
        }
      }
    },
    [token, stopSpeech],
  );

  // Connect state + SSE (never re-runs when toggling voice)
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
        if (state.ui_version && !initialUiVersionRef.current) {
          initialUiVersionRef.current = state.ui_version;
        }
        setRole(state.role);
        setIsSolo(Boolean(state.solo));

        const cName = state.instance?.companion || "Kūkai";
        const lId = state.instance?.learner?.id || "learner";
        const lName = state.instance?.learner?.name || "Learner";
        setCompanionName(cName);
        setLearnerId(lId);
        setLearnerName(lName);
        setSenderId(lId);
        setGuides((state.instance?.guides || []).filter((g) => g.id !== lId));

        const initialCanvas = state.canvas || { kind: "empty", title: "" };
        const initialGraph = state.graph || { version: 1, streams: [], nodes: [], edges: [], updated_at: "" };
        setCanvas(initialCanvas);
        setGraph(initialGraph);
        setProjects(state.projects || []);
        setContextTokens(state.session?.context_tokens || 0);
        setMaxContextTokens(state.session?.max_context || 120000);
        document.title = `${cName} Studio`;

        const hydrated: ChatMessage[] = [];
        (state.history || []).forEach((h, i) => {
          hydrated.push({ id: `h-u-${i}`, role: "user", sender: h.sender || "You", text: h.message });
          if (h.reply) {
            hydrated.push({ id: `h-b-${i}`, role: "bot", sender: cName, text: h.reply });
          }
        });
        setMessages(hydrated);

        const hasActiveStream = (initialGraph.streams || []).some((s) => (s.status ?? "active") === "active");
        if ((!initialCanvas || initialCanvas.kind === "empty") && hasActiveStream) {
          setActiveTab("atlas");
        }

        if (state.busy) {
          setStatusText("Working...");
          setStatusTone("busy");
          setWorkingLabel("Working...");
          setWorkingStartedAt(Date.now());
        }

        es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
        es.onopen = () => {
          if (!workingLabelRef.current) {
            setStatusText("Ready");
            setStatusTone("live");
          }
        };
        es.onerror = () => {
          setStatusText("Reconnecting...");
          setStatusTone("idle");
        };
        es.onmessage = (ev) => {
          const data = JSON.parse(ev.data);
          if (data.type === "hello") {
            if (typeof data.ui_version === "string" && data.ui_version) {
              if (!initialUiVersionRef.current) {
                initialUiVersionRef.current = data.ui_version;
              } else if (data.ui_version !== initialUiVersionRef.current) {
                const isIdle =
                  canvasKindRef.current === "empty" &&
                  messagesLenRef.current === 0 &&
                  !workingLabelRef.current &&
                  !isRecordingRef.current &&
                  !speakingNowRef.current &&
                  pageRef.current === "studio";
                if (isIdle) {
                  window.location.reload();
                  return;
                }
                setUpdateAvailable(true);
              }
            }
            if (data.busy) {
              setStatusText("Working...");
              setStatusTone("busy");
              if (!workingLabelRef.current && !streamingIdRef.current) {
                setWorkingLabel("Working...");
                setWorkingStartedAt(Date.now());
              }
            }
          } else if (data.type === "turn_start") {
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
            if (!streamingIdRef.current) {
              setWorkingLabel(label);
              setWorkingStartedAt((cur) => cur ?? Date.now());
            }
          } else if (data.type === "speak") {
            if (data.text) {
              setStatusText(data.text);
              setStatusTone("busy");
              if (!streamingIdRef.current) {
                setWorkingLabel(data.text);
                setWorkingStartedAt((cur) => cur ?? Date.now());
              }
              speakTextRef.current(data.text);
            }
          } else if (data.type === "step") {
            if (data.state === "ACTIVE" && data.step_type !== "agent_response") {
              const friendly = formatStepLabel(data.step_type);
              setStatusText(friendly);
              setStatusTone("busy");
              if (!streamingIdRef.current) {
                setWorkingLabel(friendly);
                setWorkingStartedAt((cur) => cur ?? Date.now());
              }
            }
          } else if (data.type === "session_reset") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            streamingIdRef.current = null;
          } else if (data.type === "delta") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            setMessages((prev) => {
              const sid = streamingIdRef.current;
              if (!sid) {
                const newId = `b-${Date.now()}-${Math.random()}`;
                streamingIdRef.current = newId;
                return [...prev, { id: newId, role: "bot", sender: companionNameRef.current, text: data.text }];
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
                return [...prev, { id: `b-${Date.now()}`, role: "bot", sender: companionNameRef.current, text: data.text }];
              });
              speakTextRef.current(data.text);
            }
            setStatusText("Ready");
            setStatusTone("live");
            if (data.projects) setProjects(data.projects);
            if (data.graph) setGraph(data.graph);
            if (typeof data.context_tokens === "number") setContextTokens(data.context_tokens);
          } else if (data.type === "stopped") {
            setWorkingLabel(null);
            setWorkingStartedAt(null);
            const sid = streamingIdRef.current;
            streamingIdRef.current = null;
            setMessages((prev) => {
              if (!sid) {
                return [...prev, { id: `s-${Date.now()}`, role: "bot", sender: companionNameRef.current, text: "(Stopped)" }];
              }
              return prev.map((m) => (m.id === sid && !m.text ? { ...m, text: "(Stopped)" } : m));
            });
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
  }, [token]);

  const sendChat = useCallback(
    async (text: string, streamId?: string, opts?: { resetSession?: boolean }) => {
      if (!text.trim()) return;
      try {
        await apiFetch("/api/chat", token, {
          method: "POST",
          body: JSON.stringify({
            message: text.trim(),
            ...(role === "guide" && !isSolo ? { sender: senderId } : {}),
            ...(streamId ? { stream: streamId } : {}),
            ...(opts?.resetSession ? { reset_session: true } : {}),
            ...(activeTabRef.current === "canvas" && latestCanvasStateRef.current !== null
              ? { canvas_state: latestCanvasStateRef.current }
              : {}),
          }),
        });
      } catch (e: any) {
        if (e instanceof ApiError && e.status === 401) {
          setNeedsAuth(true);
          return;
        }
        if (e instanceof ApiError && e.status === 403 && (e.data?.quiet_hours || e.data?.daily_limit)) {
          setMessages((prev) => [
            ...prev,
            {
              id: `r-${Date.now()}`,
              role: "rhythm",
              sender: "Rhythm",
              text: e.message || "Time for a calm break — let's continue tomorrow!",
            },
          ]);
          setStatusText(e.data?.quiet_hours ? "Quiet hours" : "Paused for today");
          setStatusTone("idle");
          return;
        }
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "bot", sender: "Error", text: e?.message || "Could not send message." },
        ]);
      }
    },
    [token, role, isSolo, senderId],
  );

  const startFreshSession = useCallback(async () => {
    stopSpeech();
    setCanvas({ kind: "empty", title: "" });
    latestCanvasStateRef.current = null;
    setFocusMode(false);
    setActiveTab("canvas");
    setMessages([]);
    setContextTokens(0);
    streamingIdRef.current = null;
    await apiFetch("/api/canvas", token, {
      method: "POST",
      body: JSON.stringify({ kind: "empty" }),
    }).catch(() => {});
    await apiFetch("/api/session/reset", token, { method: "POST" }).catch(() => {});
  }, [token, stopSpeech]);

  const openNodeFromAtlas = useCallback(
    async (node: KnowledgeNode) => {
      stopSpeech();
      const nextCanvas: CanvasState = node.artifact_url
        ? { kind: "url", title: node.title, url: node.artifact_url, shareable: true }
        : { kind: "empty", title: "" };
      setCanvas(nextCanvas);
      latestCanvasStateRef.current = null;
      setActiveTab("canvas");
      setFocusMode(false);
      setMessages([]);
      setContextTokens(0);
      streamingIdRef.current = null;
      await apiFetch("/api/canvas", token, {
        method: "POST",
        body: JSON.stringify(nextCanvas),
      }).catch(() => {});
      const prompt = node.status === "lit" ? `Let's revisit "${node.title}"!` : `Let's explore "${node.title}"!`;
      void sendChat(prompt, node.stream_id, { resetSession: true });
    },
    [token, stopSpeech, sendChat],
  );

  const startNewTopicFromAtlas = useCallback(
    async (topic: string) => {
      stopSpeech();
      setCanvas({ kind: "empty", title: "" });
      latestCanvasStateRef.current = null;
      setActiveTab("canvas");
      setFocusMode(false);
      setMessages([]);
      setContextTokens(0);
      streamingIdRef.current = null;
      await apiFetch("/api/canvas", token, {
        method: "POST",
        body: JSON.stringify({ kind: "empty" }),
      }).catch(() => {});
      void sendChat(`Let's start a new learning stream about "${topic}"!`, undefined, { resetSession: true });
    },
    [token, stopSpeech, sendChat],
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
    // Barge-in: stop companion speech immediately so the mic never records itself
    stopSpeech();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const mime = pickAudioMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const actualMime = rec.mimeType || mime || "audio/webm";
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
        const blob = new Blob(chunks, { type: actualMime });
        if (blob.size < 500) {
          setStatusText("Ready");
          setStatusTone("live");
          return;
        }
        setStatusText("Transcribing...");
        setStatusTone("busy");
        try {
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: {
              authorization: `Bearer ${token}`,
              "content-type": actualMime,
            },
            body: blob,
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.text) {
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
  }, [isRecording, stopRecording, stopSpeech, token, sendChat]);

  // Keyboard shortcuts: Space toggles voice when not typing, Escape exits Settings or Focus Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || el?.isContentEditable) {
          return;
        }
        if (needsAuth || page === "settings") return;
        e.preventDefault();
        void toggleMic();
      } else if (e.key === "Escape") {
        if (page === "settings") {
          setPage("studio");
        } else if (focusMode) {
          setFocusMode(false);
        } else if (isSpeaking) {
          stopSpeech();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleMic, needsAuth, page, focusMode, isSpeaking, stopSpeech]);

  if (page === "settings") {
    return (
      <SettingsPage
        token={token}
        isSolo={isSolo}
        companionName={companionName}
        graph={graph}
        contextTokens={contextTokens}
        maxContextTokens={maxContextTokens}
        onBack={() => setPage("studio")}
        onGraphChange={setGraph}
        onPreviewVoice={(v, style) => void previewVoice(v, style)}
      />
    );
  }

  const shareUrl = canvas?.shareable && canvas?.url ? canvas.url : "";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Header */}
      <header className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-2.5 sm:px-3.5 min-w-0">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => void startFreshSession()}
            title="Home — Fresh session"
            aria-label="Home — Fresh session"
            className="flex items-center gap-2 shrink-0 rounded-lg px-1 py-0.5 -ml-1 hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <Logo size={28} />
            <span className="text-[15px] sm:text-[16px] font-bold tracking-tight">{companionName}</span>
          </button>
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
          {(workingLabel || isSpeaking) && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                stopSpeech();
                if (workingLabel) {
                  void apiFetch("/api/stop", token, { method: "POST" });
                }
              }}
              title={workingLabel ? "Stop current turn & speech" : "Stop speaking (keeps Voice ON)"}
            >
              <Square className="h-3 w-3 fill-current" />
              <span className="hidden sm:inline">Stop</span>
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => void startFreshSession()}
            title="Start a fresh session (clears chat & Canvas)"
            aria-label="New session"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              voiceEnabledRef.current = next;
              localStorage.setItem(VOICE_KEY, next ? "on" : "off");
              if (!next) stopSpeech();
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
            aria-label="Switch Light / Dark theme"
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
              <Button size="icon" title="More actions" aria-label="More actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onSelect={async () => {
                  stopSpeech();
                  await apiFetch("/api/session/reset", token, { method: "POST" });
                  setMessages([
                    {
                      id: `sys-${Date.now()}`,
                      role: "bot",
                      sender: "System",
                      text: "Started a fresh conversation (memory & Atlas preserved).",
                    },
                  ]);
                  setContextTokens(0);
                }}
              >
                Reset chat (keep Canvas)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => window.location.reload()}>Reload Studio</DropdownMenuItem>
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
                  onClick={() => {
                    setActiveTab(tab);
                    if (tab !== "canvas") setFocusMode(false);
                  }}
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
                isSpeaking={isSpeaking}
                isRecording={isRecording}
                micRingPx={micRingPx}
                statusText={statusText}
                focusMode={focusMode}
                onToggleFocus={setFocusMode}
                onToggleMic={() => void toggleMic()}
                onStopSpeech={stopSpeech}
                onSendPrompt={(prompt, streamId) => void sendChat(prompt, streamId)}
              />
            )}
            {activeTab === "atlas" && (
              <AtlasView
                graph={graph}
                companionName={companionName}
                onSelectNode={(node) => void openNodeFromAtlas(node)}
                onStartNewTopic={(topic) => void startNewTopicFromAtlas(topic)}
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
                  const nextCanvas: CanvasState = {
                    kind: "url",
                    title: p.title || p.slug,
                    url: p.url,
                    shareable: true,
                  };
                  setCanvas(nextCanvas);
                  latestCanvasStateRef.current = null;
                  setActiveTab("canvas");
                  void apiFetch("/api/canvas", token, {
                    method: "POST",
                    body: JSON.stringify(nextCanvas),
                  }).catch(() => {});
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
            isSolo={isSolo}
            learnerId={learnerId}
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

      {/* Calm Update Available Toast */}
      {updateAvailable && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3.5 py-2 text-xs text-[var(--text)] shadow-lg backdrop-blur"
        >
          <span className="font-medium whitespace-nowrap">Studio updated</span>
          <Button size="sm" variant="primary" onClick={() => window.location.reload()} className="h-7 rounded-full px-2.5 text-xs">
            <RefreshCw className="h-3 w-3" />
            Reload
          </Button>
          <button
            type="button"
            onClick={() => setUpdateAvailable(false)}
            aria-label="Dismiss update notice"
            className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
