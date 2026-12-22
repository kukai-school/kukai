import { useState } from "react";
import { Mic, Maximize2, Minimize2, RefreshCw, Square } from "lucide-react";
import type { CanvasState, KnowledgeGraph } from "@/lib/api";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

export function CanvasStage({
  canvas,
  graph,
  companionName,
  token,
  isBusy,
  isSpeaking,
  isRecording,
  micRingPx,
  statusText,
  focusMode,
  onToggleFocus,
  onToggleMic,
  onStopSpeech,
  onSendPrompt,
}: {
  canvas: CanvasState;
  graph: KnowledgeGraph;
  companionName: string;
  token: string;
  isBusy: boolean;
  isSpeaking: boolean;
  isRecording: boolean;
  micRingPx: number;
  statusText: string;
  focusMode: boolean;
  onToggleFocus: (next: boolean) => void;
  onToggleMic: () => void;
  onStopSpeech: () => void;
  onSendPrompt: (prompt: string, streamId?: string) => void;
}) {
  const [chipPage, setChipPage] = useState(0);
  const isEmpty = !canvas || canvas.kind === "empty";

  const activeStreams = [...(graph?.streams || [])]
    .filter((st) => (st.status ?? "active") === "active")
    .sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));

  const buckets = activeStreams.map((st) =>
    (graph?.nodes || [])
      .filter((n) => n.stream_id === st.id && n.status === "frontier" && n.title)
      .sort((a, b) => (b.updated_at || b.created_at || "").localeCompare(a.updated_at || a.created_at || ""))
      .map((n) => ({
        title: n.title,
        stream_id: st.id,
        emoji: st.emoji || "",
        isFrontier: true,
      })),
  );

  const sprouts: Array<{ title: string; stream_id?: string; emoji?: string; isFrontier?: boolean }> = [];
  const maxLen = buckets.reduce((acc, b) => Math.max(acc, b.length), 0);
  for (let i = 0; i < maxLen; i++) {
    for (const b of buckets) {
      if (b[i]) sprouts.push(b[i]);
    }
  }

  const fallbackChips: Array<{ title: string; stream_id?: string; emoji?: string; isFrontier?: boolean }> = [
    { title: "Why do planets orbit instead of falling?", emoji: "🚀" },
    { title: "Let's build an orbit dodger game", emoji: "🎮" },
    { title: "How do musical chords work?", emoji: "🎹" },
  ];

  const startIdx = sprouts.length > 0 ? chipPage % sprouts.length : 0;
  const starterChips =
    sprouts.length > 0
      ? Array.from({ length: Math.min(3, sprouts.length) }, (_, idx) => sprouts[(startIdx + idx) % sprouts.length])
      : fallbackChips;

  const withToken = (url: string) =>
    url + (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--stage-bg)]">
      {/* Top Stage Working Progress Bar */}
      <div
        className={cn(
          "stage-progress-bar pointer-events-none absolute top-0 left-0 right-0 z-20 h-[3px] overflow-hidden transition-opacity duration-200",
          isBusy ? "opacity-100" : "opacity-0",
        )}
        aria-hidden="true"
      />

      {isEmpty ? (
        <div className="no-scrollbar m-3 max-h-[calc(100%-24px)] w-full max-w-[440px] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 text-center shadow-sm">
          <div className="flex justify-center">
            <Logo size={36} />
          </div>
          <h2 className="mt-2.5 text-base sm:text-lg font-bold tracking-tight text-[var(--text)]">
            What are you curious about?
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
            Ask <strong>{companionName}</strong> anything by voice or text, or open <strong>Atlas</strong> to explore your Learning Streams.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {starterChips.map((chip) => (
              <button
                key={`${chip.stream_id || "default"}-${chip.title}`}
                type="button"
                onClick={() =>
                  onSendPrompt(
                    chip.isFrontier ? `Let's explore "${chip.title}"!` : chip.title,
                    chip.stream_id,
                  )
                }
                className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                {chip.emoji ? `${chip.emoji} ` : ""}
                {chip.title}
              </button>
            ))}
          </div>
          {sprouts.length > 3 && (
            <button
              type="button"
              onClick={() => setChipPage((p) => (p + 3) % sprouts.length)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              More ideas
            </button>
          )}
        </div>
      ) : canvas.kind === "image" && canvas.url ? (
        <img
          src={withToken(canvas.url)}
          alt={canvas.title || "Canvas image"}
          className="max-h-full max-w-full object-contain"
        />
      ) : canvas.kind === "video" && canvas.url ? (
        <iframe
          src={canvas.url}
          title={canvas.title || "Video"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0 bg-black"
        />
      ) : canvas.url ? (
        <iframe
          src={canvas.kind === "html" ? withToken(canvas.url) : canvas.url}
          title={canvas.title || "Canvas"}
          sandbox="allow-scripts allow-forms allow-pointer-lock allow-same-origin"
          className="h-full w-full border-0 bg-white"
        />
      ) : null}

      {/* Fullscreen Focus Floating Pill */}
      {focusMode && (
        <div className="absolute right-4 bottom-4 z-30 flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 p-1.5 pr-2.5 shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={onToggleMic}
            title="Click or press Space to talk"
            aria-label="Toggle microphone"
            style={isRecording ? { boxShadow: `0 0 0 ${micRingPx}px rgba(239, 68, 68, 0.3)` } : undefined}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors cursor-pointer",
              isRecording ? "bg-[var(--coral)]" : "bg-[var(--accent)]",
            )}
          >
            <Mic className="h-4 w-4" />
          </button>
          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeech}
              title="Stop speaking"
              aria-label="Stop speaking"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--coral)] text-white hover:opacity-90 cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          )}
          <span className="max-w-[160px] truncate text-xs font-medium text-[var(--muted)]">{statusText}</span>
          <button
            type="button"
            onClick={() => onToggleFocus(false)}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Minimize2 className="h-3 w-3" />
            Exit
          </button>
        </div>
      )}

      {/* Subtle expand button when not in focus mode and canvas is active */}
      {!isEmpty && !focusMode && (
        <button
          type="button"
          onClick={() => onToggleFocus(true)}
          title="Expand Canvas fullscreen"
          aria-label="Expand Canvas fullscreen"
          className="hidden sm:inline-flex absolute right-3 bottom-3 z-20 h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]/90 text-[var(--text)] shadow-sm backdrop-blur hover:border-[var(--accent)] cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
