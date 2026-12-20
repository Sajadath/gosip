import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Cpu, MemoryStick, Activity, Timer, Users, HardDrive, RefreshCw, TriangleAlert } from "lucide-react";
import {
  Chart,
  LineController,
  CategoryScale,
  LinearScale,
  Tooltip,
  PointElement,
  LineElement,
  Filler,
} from "chart.js";
import type { System } from "./AdminSections";
import type { Sample } from "@/server/metrics";
import { formatBytes } from "@/shared/files";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/Button";

Chart.register(LineController, CategoryScale, LinearScale, Tooltip, PointElement, LineElement, Filler);
const series = [
  ["cpu", "Process CPU", Cpu, "#8b72e4"],
  ["memory", "Resident memory", MemoryStick, "#129e91"],
  ["traffic", "API requests", Activity, "#418bdc"],
  ["latency", "Mean response time", Timer, "#de8738"],
] as const;
type Metric = (typeof series)[number][0];
function format(key: Metric, n: number) {
  if (key === "memory") return formatBytes(n);
  return n + (key === "cpu" ? "%" : key === "traffic" ? " /s" : " ms");
}

function Plot({ metric, color, history }: { metric: Metric; color: string; history: Sample[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const chart = useRef<Chart<"line", (number | null)[]> | null>(null);
  const reduced = useReducedMotion();
  const { resolved } = useTheme();
  useEffect(() => {
    const canvas = ref.current!;
    const muted = getComputedStyle(canvas).color;
    const ctx = canvas.getContext("2d")!;
    const plot = new Chart<"line", (number | null)[]>(ctx, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          {
            data: [],
            fill: "start",
            borderColor: color,
            borderWidth: 2,
            pointRadius: 1,
            pointHoverRadius: 4,
            cubicInterpolationMode: "monotone",
            backgroundColor: ({ chart }) => {
              const fill = ctx.createLinearGradient(0, 0, 0, chart.height);
              fill.addColorStop(0, color + "50");
              fill.addColorStop(1, color + "03");
              return fill;
            },
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: reduced ? false : { duration: 450, easing: "easeOutQuart" },
        interaction: { mode: "index", intersect: false },
        plugins: {
          tooltip: { displayColors: false, callbacks: { label: (item) => format(metric, Number(item.raw)) } },
        },
        scales: {
          x: {
            border: { display: false },
            grid: { display: false },
            ticks: { maxTicksLimit: 4, maxRotation: 0, color: muted, font: { size: 10 } },
          },
          y: {
            beginAtZero: metric !== "memory",
            grace: "10%",
            border: { display: false },
            grid: { color: resolved === "dark" ? "#ffffff15" : "#00000010" },
            ticks: {
              color: muted,
              maxTicksLimit: 4,
              font: { size: 10 },
              callback: (n) => (metric === "memory" ? formatBytes(Number(n)) : n),
            },
          },
        },
      },
    });
    chart.current = plot;
    return () => plot.destroy();
  }, [metric, color, reduced, resolved]);
  useEffect(() => {
    const plot = chart.current!;
    plot.data.labels = history.map((v) => new Date(v.time).toLocaleTimeString([], { hour12: false }));
    plot.data.datasets[0].data = history.map((v) => v[metric]);
    plot.data.datasets[0].pointRadius = history.length < 5 ? 3 : 0;
    plot.update();
  }, [history, metric, color, reduced, resolved]);
  return (
    <div className="relative h-36">
      <canvas ref={ref} className="text-muted" aria-label={metric + " history"} role="img" />
    </div>
  );
}

export function Health({
  data,
  refresh,
  loading,
  error,
}: {
  data: System;
  refresh: () => Promise<unknown>;
  loading: boolean;
  error: boolean;
}) {
  const [range, set] = useState(5);
  const history = data.history.slice(-range * 12);
  const used = data.total - data.free;
  const percent = data.total ? (used / data.total) * 100 : 0;
  const failures = history.reduce((n, h) => n + h.errors, 0);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">Server health</h2>
          <span
            className={"flex items-center gap-1.5 text-xs font-medium " + (error ? "text-danger" : "text-online")}
          >
            <span className="size-2 rounded-full bg-current" />
            {error ? "Disconnected" : "Live"}
          </span>
        </div>
        <div className="flex gap-2">
          <div className="flex rounded-full bg-surface p-1">
            {[5, 15, 60].map((m) => (
              <button
                key={m}
                aria-pressed={range === m}
                onClick={() => set(m)}
                className="relative h-8 w-14 text-xs font-semibold"
              >
                {range === m && (
                  <motion.span layoutId="range" className="absolute inset-0 rounded-full bg-accent-subtle" />
                )}
                <span className="relative">{m === 60 ? "1h" : m + "m"}</span>
              </button>
            ))}
          </div>
          <Button size="icon" variant="ghost" title="Refresh" onClick={() => void refresh()}>
            <RefreshCw className={loading ? "animate-spin" : ""} />
          </Button>
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-5 border-y border-line py-4 sm:grid-cols-4">
        {(
          [
            ["Online users", data.online, Users],
            [
              "Uptime",
              Math.floor(data.uptime / 3600) +
                "h " +
                (Math.floor(data.uptime / 60) % 60) +
                "m " +
                (data.uptime % 60) +
                "s",
              Timer,
            ],
            ["Server errors", failures, TriangleAlert],
            ["Disk free", formatBytes(data.free), HardDrive],
          ] as const
        ).map(([label, value, Icon]) => (
          <div key={label}>
            <div className="flex items-center gap-2 text-xs text-muted">
              <Icon size={15} />
              {label}
            </div>
            <div className="mt-1.5 text-lg font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {series.map(([key, name, Icon, color], i) => {
          const values = history.flatMap((h) => (h[key] === null ? [] : [h[key]]));
          const now = history.at(-1)?.[key] ?? (key === "memory" ? data.memory : null);
          return (
            <motion.section
              key={key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.045 }}
              className="tg-island min-w-0 rounded-[20px] p-4 sm:p-5"
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Icon size={17} color={color} />
                {name}
              </div>
              <div className="mb-3 mt-1 flex flex-wrap items-baseline justify-between gap-1">
                <div className="text-xl font-semibold tabular-nums">
                  {now === null ? "No samples" : format(key, now)}
                </div>
                <span className="text-xs text-muted">
                  {values.length
                    ? "Peak " + format(key, Math.max(...values))
                    : history.length
                      ? "No requests"
                      : "Collecting data"}
                </span>
              </div>
              <Plot history={history} metric={key} color={color} />
            </motion.section>
          );
        })}
      </div>
      <div className="mt-6 flex justify-between gap-3 text-sm font-semibold">
        <span>Disk usage</span>
        <span>{percent.toFixed(1)}%</span>
      </div>
      <div className="my-2 h-2 rounded-full bg-surface">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: percent / 100 }}
          className={"h-full origin-left rounded-full " + (percent > 90 ? "bg-danger" : "bg-accent")}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        <span>
          {formatBytes(used)} used of {formatBytes(data.total)}
        </span>
        <span>{data.cores} logical CPUs · 5s samples</span>
      </div>
    </>
  );
}
