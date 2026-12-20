import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { sileo } from "sileo";
type Clip = { id: string; kind: string; name: string };
export function Clips({ children, select }: { children: ReactNode; select: (file: File) => void }) {
  const [tab, set] = useState("emoji"),
    [q, search] = useState("");
  const { data, refetch, isError } = useQuery({
    queryKey: ["clips"],
    enabled: tab !== "emoji",
    queryFn: async (): Promise<Clip[]> => {
      const r = await fetch("/api/clips");
      if (!r.ok) throw Error();
      return r.json();
    },
  });
  async function change(url: string, method: string, body?: File) {
    const res = await fetch(url, { method, body });
    if (!res.ok) sileo.error({ title: (await res.json()).error });
    else await refetch();
  }
  return (
    <div className="max-w-full">
      <div className="flex justify-around gap-2 p-2 text-sm">
        {["emoji", "gif", "sticker"].map((v, i) => (
          <button
            key={v}
            type="button"
            className={tab === v ? "font-semibold text-accent-text" : "text-muted"}
            onClick={() => set(v)}
          >
            {["Emoji", "GIFs", "Stickers"][i]}
          </button>
        ))}
      </div>
      {tab === "emoji" ? (
        children
      ) : (
        <div className="h-72 w-80 max-w-full overflow-auto p-2">
          <div className="mb-2 flex items-center gap-2">
            <input
              className="min-w-0 flex-1 rounded bg-raised p-2 text-sm"
              placeholder="Search library"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <label title="Add to library" className="cursor-pointer">
              <Plus />
              <input
                hidden
                type="file"
                accept={tab === "gif" ? "image/gif" : "image/webp,image/png,image/jpeg"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file)
                    void change("/api/clips?kind=" + tab + "&name=" + encodeURIComponent(file.name), "POST", file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {isError ? (
            "Library unavailable"
          ) : !data ? (
            "Loading..."
          ) : !data.some((item) => item.kind === tab) ? (
            <p className="py-12 text-center text-sm text-muted">Your library is empty</p>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            {data
              ?.filter((c) => c.kind === tab && c.name.toLowerCase().includes(q.toLowerCase()))
              .map((c) => {
                const url = "/api/clips?id=" + c.id;
                return (
                  <div key={c.id} className="relative">
                    <button
                      type="button"
                      title={c.name}
                      onClick={async () => {
                        const response = await fetch(url);
                        if (!response.ok) return;
                        const blob = await response.blob();
                        select(
                          new File([blob], tab === "gif" ? c.name : "sticker-" + c.id + ".webp", {
                            type: blob.type,
                          }),
                        );
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img loading="lazy" className="aspect-square w-full object-contain" src={url} alt={c.name} />
                    </button>
                    <button
                      type="button"
                      className="absolute right-0 top-0 rounded-full bg-raised p-1"
                      title="Remove"
                      onClick={() => void change(url, "DELETE")}
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
