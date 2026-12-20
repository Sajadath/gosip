import { availableParallelism } from "node:os";
import { onlineUserCount } from "./realtime";
import { maintenance } from "./maintenance";

export type Sample = {
  time: number;
  cpu: number;
  memory: number;
  online: number;
  traffic: number;
  latency: number | null;
  errors: number;
};
const globalMetrics = globalThis as typeof globalThis & { gosipSamples?: ReturnType<typeof monitor> };
function monitor() {
  const history: Sample[] = [];
  let last = performance.now(),
    previous = process.cpuUsage(),
    requests = 0,
    duration = 0,
    errors = 0;
  const cores = availableParallelism();
  function sample() {
    const now = performance.now(),
      elapsed = now - last,
      usage = process.cpuUsage();
    const cpu = (usage.user + usage.system - previous.user - previous.system) / (elapsed * 10 * cores);
    history.push({
      time: Date.now(),
      cpu: Math.round(cpu * 100) / 100,
      memory: process.memoryUsage.rss(),
      online: onlineUserCount(),
      traffic: Math.round((requests * 100000) / elapsed) / 100,
      latency: requests ? Math.round((duration * 10) / requests) / 10 : null,
      errors,
    });
    if (history.length > 720) history.shift();
    previous = usage;
    last = now;
    requests = duration = errors = 0;
  }
  setInterval(sample, 5000).unref();
  return {
    history,
    cores,
    record(ms: number, status: number) {
      requests++;
      duration += ms;
      if (status >= 500) errors++;
    },
  };
}
export function metrics() {
  return (globalMetrics.gosipSamples ??= monitor());
}
export function record(ms: number, status: number) {
  if (!maintenance.progress.active) metrics().record(ms, status);
}
