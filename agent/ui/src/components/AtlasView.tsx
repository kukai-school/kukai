import { useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import dagre from "@dagrejs/dagre";
import { Archive, ChevronDown, ChevronRight, GitBranch, Plus, RotateCcw, Sparkles } from "lucide-react";
import type { KnowledgeGraph, KnowledgeNode, LearningStream } from "@/lib/api";
import { Button, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type TopicNodeData = {
  label: string;
  node: KnowledgeNode;
  streamColor: string;
  streamEmoji: string;
};

function TopicNode({ data }: NodeProps<Node<TopicNodeData>>) {
  const { node, streamColor, streamEmoji } = data;
  const isLit = node.status === "lit";

  return (
    <div
      className={cn(
        "group relative min-w-[150px] max-w-[200px] cursor-pointer rounded-xl px-3 py-2 text-left transition-all",
        isLit
          ? "border bg-[var(--surface)] shadow-sm hover:-translate-y-0.5"
          : "border border-dashed border-[var(--frontier-border)] bg-[var(--frontier-bg)] opacity-85 hover:opacity-100 hover:border-[var(--accent)]",
      )}
      style={isLit ? { borderColor: streamColor } : undefined}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-[var(--border)]" />
      <div className="flex items-center gap-1.5">
        <span
          className="inline-block h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: isLit ? streamColor : "var(--frontier-border)" }}
        />
        <span className="text-[11px] font-medium text-[var(--muted)]">{streamEmoji}</span>
        <span className="truncate text-[12px] font-semibold text-[var(--text)]">{node.title}</span>
      </div>
      {node.summary && (
        <div className="mt-0.5 line-clamp-1 text-[10.5px] text-[var(--muted)]">{node.summary}</div>
      )}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-[var(--border)]" />
    </div>
  );
}

const nodeTypes = { topic: TopicNode };

function layoutGraph(
  streams: LearningStream[],
  nodes: KnowledgeNode[],
  edges: KnowledgeGraph["edges"],
  showBridges: boolean,
): { rfNodes: Node<TopicNodeData>[]; rfEdges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", nodesep: 28, ranksep: 64, marginx: 20, marginy: 20 });

  const streamMap = Object.fromEntries(streams.map((s) => [s.id, s]));
  const nodeIds = new Set(nodes.map((n) => n.id));

  for (const n of nodes) {
    g.setNode(n.id, { width: 185, height: n.summary ? 54 : 38 });
  }

  for (const e of edges) {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) continue;
    // Only use intra-stream / sprout edges for tree layout so cross-stream bridges don't tangle trees.
    if (e.kind !== "bridge") {
      g.setEdge(e.from, e.to);
    }
  }

  dagre.layout(g);

  const rfNodes: Node<TopicNodeData>[] = nodes.map((n) => {
    const pos = g.node(n.id) || { x: 0, y: 0 };
    const st = streamMap[n.stream_id];
    return {
      id: n.id,
      type: "topic",
      position: { x: pos.x - 92, y: pos.y - 22 },
      data: {
        label: n.title,
        node: n,
        streamColor: st?.color || "#2563EB",
        streamEmoji: st?.emoji || "✨",
      },
    };
  });

  const rfEdges: Edge[] = [];
  edges.forEach((e, idx) => {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) return;
    if (e.kind === "bridge" && !showBridges) return;
    const targetNode = nodes.find((n) => n.id === e.to);
    const isBridge = e.kind === "bridge";
    const isFrontier = targetNode?.status === "frontier";
    rfEdges.push({
      id: `${e.from}-${e.to}-${e.kind}-${idx}`,
      source: e.from,
      target: e.to,
      type: "smoothstep",
      animated: false,
      style: isBridge
        ? { stroke: "var(--coral)", strokeWidth: 1.75, strokeDasharray: "5 4", opacity: 0.75 }
        : {
            stroke: "var(--frontier-border)",
            strokeWidth: 1.5,
            strokeDasharray: isFrontier ? "4 4" : undefined,
          },
      label: isBridge ? "bridge" : undefined,
      labelStyle: isBridge ? { fontSize: 10, fill: "var(--coral)", fontWeight: 600 } : undefined,
    });
  });

  return { rfNodes, rfEdges };
}

export function AtlasView({
  graph,
  companionName,
  onExplore,
  onSetStreamStatus,
}: {
  graph: KnowledgeGraph;
  companionName: string;
  onExplore: (prompt: string, streamId?: string) => void;
  onSetStreamStatus: (streamId: string, status: "active" | "resting") => Promise<void>;
}) {
  const [selectedStream, setSelectedStream] = useState<string>("all");
  const [showBridges, setShowBridges] = useState<boolean>(true);
  const [showResting, setShowResting] = useState<boolean>(false);
  const [newTopic, setNewTopic] = useState<string>("");
  const [addingTopic, setAddingTopic] = useState<boolean>(false);

  const allStreams = graph?.streams || [];
  const activeStreams = allStreams.filter((s) => (s.status ?? "active") === "active");
  const restingStreams = allStreams.filter((s) => s.status === "resting");

  useEffect(() => {
    if (selectedStream !== "all" && !activeStreams.some((s) => s.id === selectedStream)) {
      setSelectedStream("all");
    }
  }, [selectedStream, activeStreams]);

  const visibleStreamIds = useMemo(() => {
    if (selectedStream !== "all") return new Set([selectedStream]);
    return new Set(activeStreams.map((s) => s.id));
  }, [selectedStream, activeStreams]);

  const visibleNodes = useMemo(
    () => (graph?.nodes || []).filter((n) => visibleStreamIds.has(n.stream_id)),
    [graph?.nodes, visibleStreamIds],
  );

  const { rfNodes, rfEdges } = useMemo(
    () => layoutGraph(activeStreams, visibleNodes, graph?.edges || [], showBridges),
    [activeStreams, visibleNodes, graph?.edges, showBridges],
  );

  const handleStartTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTopic.trim();
    if (!clean) return;
    onExplore(`Let's start a new learning stream about "${clean}"!`);
    setNewTopic("");
    setAddingTopic(false);
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-5 space-y-5">
      {/* Top Bar: Active Streams Header + New Topic */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[var(--text)]">Active Learning Streams</h2>
          <p className="text-xs text-[var(--muted)]">
            Click any topic to explore it, or park streams you're taking a break from.
          </p>
        </div>
        <Button size="sm" onClick={() => setAddingTopic((v) => !v)}>
          <Plus className="h-3.5 w-3.5" />
          New topic
        </Button>
      </div>

      {addingTopic && (
        <form onSubmit={handleStartTopic} className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <Input
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            placeholder="What do you want to explore next? (e.g. Jazz harmony, Rockets, Spanish art)"
            autoFocus
          />
          <Button type="submit" variant="primary" size="sm">
            Start
          </Button>
        </form>
      )}

      {activeStreams.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <h3 className="text-base font-bold text-[var(--text)]">Your Curiosity Atlas is waiting</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Ask <strong>{companionName}</strong> anything in chat or click <strong>New topic</strong> above to light up your first Learning Stream.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {activeStreams.map((s) => {
            const sNodes = (graph.nodes || []).filter((n) => n.stream_id === s.id);
            const lit = sNodes.filter((n) => n.status === "lit");
            const frontier = sNodes.filter((n) => n.status === "frontier");
            return (
              <div
                key={s.id}
                className="flex flex-col gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                style={{ borderTop: `3px solid ${s.color || "var(--accent)"}` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-base">{s.emoji || "✨"}</span>
                    <span className="truncate text-sm font-bold text-[var(--text)]">{s.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-medium text-[var(--muted)]">
                      {lit.length} lit · {frontier.length} next
                    </span>
                    <button
                      type="button"
                      onClick={() => void onSetStreamStatus(s.id, "resting")}
                      title="Park this stream for now"
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[11px] font-medium text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Archive className="h-3 w-3" />
                      Park
                    </button>
                  </div>
                </div>

                {s.plan && <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted)]">{s.plan}</p>}

                <div className="flex flex-wrap gap-1.5">
                  {lit.slice(-4).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() =>
                        onExplore(
                          n.artifact_url ? `Let's revisit "${n.title}" (${n.artifact_url})` : `Let's revisit "${n.title}"!`,
                          s.id,
                        )
                      }
                      className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text)] hover:opacity-85 cursor-pointer"
                    >
                      ✦ {n.title}
                    </button>
                  ))}
                  {frontier.slice(0, 3).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onExplore(`Let's explore "${n.title}"!`, s.id)}
                      className="rounded-full border border-dashed border-[var(--frontier-border)] bg-[var(--frontier-bg)] px-2.5 py-1 text-[11.5px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
                    >
                      ○ {n.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Knowledge Tree (React Flow + Dagre) */}
      {visibleNodes.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Topic Tree</span>
              <button
                type="button"
                onClick={() => setSelectedStream("all")}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-colors",
                  selectedStream === "all"
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]",
                )}
              >
                All
              </button>
              {activeStreams.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStream(s.id)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-colors",
                    selectedStream === s.id
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]",
                  )}
                >
                  {s.emoji} {s.title}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
              <span className="hidden sm:inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-[var(--accent)]" /> Explored
              </span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full border border-dashed border-[var(--frontier-border)]" /> Frontier
              </span>
              <button
                type="button"
                onClick={() => setShowBridges((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer",
                  showBridges
                    ? "border-[var(--coral)]/40 bg-[var(--coral)]/10 text-[var(--coral)]"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]",
                )}
              >
                <GitBranch className="h-3 w-3" />
                Bridges {showBridges ? "ON" : "OFF"}
              </button>
            </div>
          </div>

          <div className="h-[340px] sm:h-[400px] w-full bg-[var(--stage-bg)]">
            <ReactFlow
              key={`${selectedStream}-${rfNodes.length}`}
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.35}
              maxZoom={1.6}
              proOptions={{ hideAttribution: true }}
              onNodeClick={(_ev, node) => {
                const n = node.data.node;
                onExplore(`Let's explore "${n.title}"!`, n.stream_id);
              }}
            >
              <Background gap={20} size={1} color="var(--border)" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        </div>
      )}

      {/* Resting / Parked Streams */}
      {restingStreams.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            onClick={() => setShowResting((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <span>Resting Streams ({restingStreams.length}) — parked for later</span>
            {showResting ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
          {showResting && (
            <div className="border-t border-[var(--border)] p-3 flex flex-wrap gap-2">
              {restingStreams.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs"
                >
                  <span>{s.emoji}</span>
                  <span className="font-medium text-[var(--text)]">{s.title}</span>
                  <button
                    type="button"
                    onClick={() => void onSetStreamStatus(s.id, "active")}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Resume
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
