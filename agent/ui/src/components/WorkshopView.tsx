import { useState } from "react";
import { Check, Copy, ExternalLink, Sparkles } from "lucide-react";
import type { ProjectItem } from "@/lib/api";
import { Button } from "@/components/ui/primitives";

export function WorkshopView({
  projects,
  companionName,
  onOpenProject,
}: {
  projects: ProjectItem[];
  companionName: string;
  onOpenProject: (p: ProjectItem) => void;
}) {
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  if (!projects || projects.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <h3 className="text-base font-bold text-[var(--text)]">Your Workshop is ready</h3>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            No shareable creations yet. Ask <strong>{companionName}</strong> to build a game, simulation, or interactive story with you!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <div
            key={p.slug}
            className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--accent)]"
          >
            <div>
              <div className="text-sm font-bold text-[var(--text)]">{p.title || p.slug}</div>
              <div className="mt-1 font-mono-code text-xs text-[var(--muted)]">/{p.slug}/</div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" onClick={() => onOpenProject(p)} className="flex-1">
                Open on Canvas
              </Button>
              <Button
                size="sm"
                title="Copy share link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(p.url);
                    setCopiedSlug(p.slug);
                    setTimeout(() => setCopiedSlug(null), 1500);
                  } catch {}
                }}
              >
                {copiedSlug === p.slug ? <Check className="h-3.5 w-3.5 text-[var(--mint)]" /> : <Copy className="h-3.5 w-3.5" />}
              </Button>
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                title="Open in new tab"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
