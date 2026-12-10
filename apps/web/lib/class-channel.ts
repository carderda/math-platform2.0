import type { StudentView } from "./classroom";

/**
 * Sync for the demo (T-SYNC): student tabs and the teacher tab talk over a BroadcastChannel. No server.
 * Students send their state on every change; the teacher says hello on load (everyone re-sends) and sends Help.
 */
export type ClassMsg =
  | { kind: "state"; student: StudentView }
  | { kind: "bye"; id: string }
  | { kind: "hello" }
  | { kind: "help"; to: string; at: number };

// @spec T-SYNC
export function openClass(classId: string, onMsg: (m: ClassMsg) => void): { send: (m: ClassMsg) => void; close: () => void } {
  if (typeof BroadcastChannel === "undefined") return { send: () => {}, close: () => {} };
  const ch = new BroadcastChannel(`mf-class:${classId}`);
  ch.onmessage = (e: MessageEvent<ClassMsg>) => onMsg(e.data);
  return { send: (m) => ch.postMessage(m), close: () => ch.close() };
}
