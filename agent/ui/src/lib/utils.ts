import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatStepLabel(stepType: string | undefined): string {
  const s = String(stepType || "").toLowerCase();
  if (!s || s === "agent_thought" || s === "thought") return "Thinking...";
  if (s.includes("search")) return "Searching the web...";
  if (s.includes("write") || s.includes("edit") || s.includes("canvas")) return "Building on Canvas...";
  if (s.includes("read") || s.includes("view") || s.includes("grep") || s.includes("find")) return "Looking something up...";
  if (s.includes("command") || s.includes("exec") || s.includes("tool")) return "Working on it...";
  return "Thinking...";
}
