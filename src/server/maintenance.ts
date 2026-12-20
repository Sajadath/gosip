import { existsSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "./config";

export type Progress = { active: boolean; step: string; percent: number; job: string; failed: boolean };
type State = {
  progress: Progress;
  listeners: Set<() => void>;
  requests: number;
  busy: boolean;
  sealed: boolean;
};
const host = globalThis as typeof globalThis & { __gosipMaintenance?: State };
export const maintenance: State = (host.__gosipMaintenance ??= {
  progress: {
    active: existsSync(join(DATA_DIR, ".restoring")),
    step: "Recovery required",
    percent: 0,
    job: "",
    failed: false,
  },
  listeners: new Set(),
  requests: 0,
  busy: false,
  sealed: false,
});
export function report(step: string, percent: number, active = true, failed = false) {
  maintenance.progress = { ...maintenance.progress, step, percent, active, failed };
  for (const send of maintenance.listeners) send();
}
