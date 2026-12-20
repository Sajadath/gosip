import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Download, Eraser, ImagePlus, Trash2, PenLine } from "lucide-react";
import { sileo } from "sileo";
type Point = [number, number];
type Stroke = { color: string; width: number; points: Point[] };
function draw(c: CanvasRenderingContext2D, s: Stroke) {
  c.lineCap = c.lineJoin = "round";
  c.lineWidth = s.width;
  c.strokeStyle = s.color;
  c.beginPath();
  c.moveTo(...s.points[0]);
  for (const p of s.points) c.lineTo(...p);
  c.stroke();
}
export function Board({ room, close }: { room: string; close: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    preview = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const [color, choose] = useState("#1469dc"),
    [width, size] = useState(5),
    [offline, status] = useState(false);
  const url = "/api/board?room=" + encodeURIComponent(room);
  useEffect(() => {
    let cursor = 0,
      stop = false,
      timer = 0;
    const c = canvas.current!.getContext("2d")!;
    c.fillStyle = "white";
    c.fillRect(0, 0, 1200, 800);
    async function sync() {
      let delay = 1200;
      try {
        const res = await fetch(url + "&after=" + cursor);
        if (!res.ok) throw Error();
        const events = await res.json();
        if (events.length === 50) delay = 10;
        for (const event of events) {
          if (stop) return;
          const action = JSON.parse(event.payload);
          if (action.clear) {
            c.fillStyle = "white";
            c.fillRect(0, 0, 1200, 800);
          } else if (action.image) {
            const img = new Image();
            img.src = action.image;
            await img.decode().catch(() => null);
            if (!stop && img.naturalWidth) c.drawImage(img, 0, 0);
          } else draw(c, action);
          cursor = event.id;
        }
        status(false);
      } catch {
        status(true);
        delay = 4000;
      }
      if (!stop) timer = window.setTimeout(sync, delay);
    }
    void sync();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [url]);
  async function send(action: unknown) {
    const res = await fetch(url, { method: "POST", body: JSON.stringify(action) }).catch(() => null);
    if (!res?.ok)
      sileo.error({ title: res?.status === 403 ? "Only moderators can clear" : "Board change not saved" });
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const s = stroke.current;
    if (!s || !e.isPrimary || s.points.length >= 5000) return;
    const r = e.currentTarget.getBoundingClientRect();
    s.points.push([
      Math.max(0, Math.min(1200, Math.round(((e.clientX - r.left) * 1200) / r.width))),
      Math.max(0, Math.min(800, Math.round(((e.clientY - r.top) * 800) / r.height))),
    ]);
    const c = e.currentTarget.getContext("2d")!;
    draw(c, { ...s, points: s.points.slice(-2) });
  }
  return (
    <Dialog
      open
      onOpenChange={close}
      title={offline ? "Whiteboard (reconnecting)" : "Shared whiteboard"}
      className="max-h-[95dvh] max-w-4xl overflow-auto"
    >
      <div className="my-3 flex flex-wrap items-center gap-3">
        <input type="color" aria-label="Pen color" value={color} onChange={(e) => choose(e.target.value)} />
        <button title="Pen" onClick={() => choose("#1469dc")}>
          <PenLine size={19} />
        </button>
        <button title="Eraser" onClick={() => choose("#ffffff")}>
          <Eraser size={19} />
        </button>
        <input
          type="range"
          aria-label="Width"
          min="1"
          max="48"
          value={width}
          onChange={(e) => size(+e.target.value)}
        />
        <label title="Add screenshot" className="cursor-pointer">
          <ImagePlus size={19} />
          <input
            type="file"
            hidden
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const image = await createImageBitmap(file);
              const scale = Math.min(1200 / image.width, 800 / image.height, 1);
              const t = document.createElement("canvas");
              t.width = image.width * scale;
              t.height = image.height * scale;
              t.getContext("2d")!.drawImage(image, 0, 0, t.width, t.height);
              image.close();
              void send({ image: t.toDataURL("image/jpeg", 0.72) });
            }}
          />
        </label>
        <button
          title="Download sketch"
          onClick={() => {
            const a = document.createElement("a");
            a.href = canvas.current!.toDataURL();
            a.download = "sketch.png";
            a.click();
          }}
        >
          <Download size={19} />
        </button>
        <button
          title="Clear for everyone"
          onClick={() => {
            if (confirm("Clear the board for everyone?")) void send({ clear: true });
          }}
        >
          <Trash2 size={19} />
        </button>
      </div>
      <div className="relative">
        <canvas ref={canvas} width={1200} height={800} className="w-full border border-line" />
        <canvas
          ref={preview}
          width={1200}
          height={800}
          className="absolute inset-0 w-full touch-none cursor-crosshair"
          onPointerDown={(e) => {
            if (!e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            stroke.current = { points: [], width, color };
            move(e);
          }}
          onPointerMove={move}
          onLostPointerCapture={() => {
            if (!stroke.current) return;
            const s = stroke.current;
            stroke.current = null;
            void send(s).then(() =>
              setTimeout(() => preview.current?.getContext("2d")?.clearRect(0, 0, 1200, 800), 1500),
            );
          }}
        />
      </div>
    </Dialog>
  );
}
