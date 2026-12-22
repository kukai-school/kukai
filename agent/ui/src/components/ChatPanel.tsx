import { useEffect, useRef, useState } from "react";
import { Mic, Send } from "lucide-react";
import type { ChatMessage } from "@/lib/api";
import { Button, Select } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

function renderInlineMarkdown(text: string): React.ReactNode[] {
  // Simple, safe inline formatter for `code`, **bold**, and *italic* without dangerouslySetInnerHTML.
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code key={idx} className="font-mono-code rounded bg-black/10 px-1 py-0.5 text-[12.5px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ChatPanel({
  messages,
  workingLabel,
  workingStartedAt,
  companionName,
  role,
  isSolo,
  learnerId,
  learnerName,
  guides,
  senderId,
  onSenderChange,
  isRecording,
  micRingPx,
  onToggleMic,
  onSend,
}: {
  messages: ChatMessage[];
  workingLabel: string | null;
  workingStartedAt: number | null;
  companionName: string;
  role: "learner" | "guide";
  isSolo: boolean;
  learnerId: string;
  learnerName: string;
  guides: Array<{ id: string; name: string; role: string }>;
  senderId: string;
  onSenderChange: (id: string) => void;
  isRecording: boolean;
  micRingPx: number;
  onToggleMic: () => void;
  onSend: (text: string) => void;
}) {
  const [input, setInput] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, workingLabel]);

  useEffect(() => {
    if (!workingStartedAt) {
      setElapsedSec(0);
      return;
    }
    setElapsedSec(Math.floor((Date.now() - workingStartedAt) / 1000));
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - workingStartedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [workingStartedAt]);

  const resizeTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = "42px";
    const next = Math.min(el.scrollHeight, 140);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > 140 ? "auto" : "hidden";
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "42px";
      textareaRef.current.style.overflowY = "hidden";
    }
    onSend(text);
  };

  const senderOptions = [
    { value: learnerId || "learner", label: learnerName || "Learner" },
    ...guides.map((g) => ({ value: g.id, label: `${g.name} (${g.role})` })),
  ];

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-[var(--bg)]">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
        {messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              "max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words",
              m.role === "user"
                ? "ml-auto bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm"
                : m.role === "rhythm"
                  ? "mr-auto border border-[var(--marigold)]/50 bg-[var(--surface)] text-[var(--text)] shadow-xs"
                  : "mr-auto border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-xs",
            )}
          >
            <div
              className={cn(
                "mb-0.5 text-[11px] font-semibold",
                m.role === "user" ? "text-white/80" : "text-[var(--muted)]",
              )}
            >
              {m.sender}
            </div>
            <div>{renderInlineMarkdown(m.text)}</div>
          </div>
        ))}

        {/* Live Working Card */}
        {workingLabel && (
          <div className="mr-auto inline-flex max-w-[90%] items-center gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--accent)_40%,var(--border))] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--text)] shadow-sm">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="working-dot-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              <span className="working-dot-2 h-1.5 w-1.5 rounded-full bg-[var(--marigold)]" />
              <span className="working-dot-3 h-1.5 w-1.5 rounded-full bg-[var(--coral)]" />
            </span>
            <span className="truncate">{workingLabel}</span>
            <span className="font-mono-code text-[11.5px] text-[var(--muted)]">{elapsedSec}s</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 border-t border-[var(--border)] bg-[var(--surface)] p-2.5 sm:p-3"
      >
        {role === "guide" && !isSolo && guides.length > 0 && (
          <div className="hidden sm:block w-32 shrink-0">
            <Select value={senderId} onValueChange={onSenderChange} options={senderOptions} />
          </div>
        )}
        <button
          type="button"
          onClick={onToggleMic}
          title="Click or press Space to talk"
          aria-label="Toggle microphone"
          style={isRecording ? { boxShadow: `0 0 0 ${micRingPx}px rgba(239, 68, 68, 0.3)` } : undefined}
          className={cn(
            "flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full text-white transition-all cursor-pointer",
            isRecording ? "bg-[var(--coral)]" : "bg-[var(--accent)] hover:opacity-95",
          )}
        >
          <Mic className="h-4 w-4" />
        </button>
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            resizeTextarea(e.target);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
          placeholder={`Ask ${companionName} anything...`}
          className="no-scrollbar h-[42px] min-h-[42px] max-h-[140px] flex-1 min-w-0 resize-none overflow-y-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-[14px] leading-[1.35] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
        />
        <Button type="submit" variant="primary" className="h-[42px] shrink-0 px-3.5">
          <Send className="h-4 w-4 sm:hidden" />
          <span className="hidden sm:inline">Send</span>
        </Button>
      </form>
    </div>
  );
}
