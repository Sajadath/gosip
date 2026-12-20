import { useRef, useState } from "react";
import { motion } from "motion/react";
import { ArchiveRestore, Download, UploadCloud, LoaderCircle, FileWarning, X } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { formatBytes } from "@/shared/files";
import type { Verified } from "@/server/restore";
const url = "/api/admin/backup";
export function Backup({ pending, refresh }: { pending: Verified | null; refresh: () => Promise<unknown> }) {
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [confirm, ask] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function upload(files: FileList) {
    setDrag(false);
    if (progress !== null || pending || !files.length) return;
    const file = files[0];
    if (files.length !== 1 || !file.size || !/(\.tar\.gz|\.tgz)$/i.test(file.name)) {
      setError("Choose a single Gosip .tar.gz archive.");
      return;
    }
    setProgress(0);
    setError("");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("x-gosip-restore", "replace");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.floor((e.loaded * 100) / e.total));
    };
    xhr.upload.onload = () => setProgress(100);
    xhr.onloadend = async () => {
      if (xhr.status !== 200)
        setError(
          xhr.status === 400
            ? "Verification failed. Check the archive and available disk space."
            : "Upload failed. Check your connection and try again.",
        );
      await refresh();
      setProgress(null);
    };
    xhr.send(file);
  }
  async function action(method: "PATCH" | "DELETE") {
    if (!pending || busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { "x-gosip-restore": pending.id } });
      if (!res.ok) throw Error();
      if (method === "PATCH") location.replace("/restoring?from=" + encodeURIComponent("/admin#backup"));
      else await refresh();
    } catch {
      setError("Could not update this backup. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <h2 className="text-lg font-semibold">Export backup</h2>
          <p className="mt-1 text-sm text-muted">
            Includes accounts, conversations and media. Store the archive securely.
          </p>
        </div>
        <a href={url} download className={buttonClass({ variant: "secondary" })}>
          <Download size={16} />
          Export backup
        </a>
      </div>
      <h2 className="mb-4 mt-6 text-lg font-semibold">Restore from backup</h2>
      <input
        ref={input}
        type="file"
        hidden
        accept=".gz,.tgz"
        onChange={(e) => {
          if (e.target.files) upload(e.target.files);
          e.target.value = "";
        }}
      />
      {!pending ? (
        <button
          type="button"
          className={
            "relative flex min-h-52 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-[20px] border border-dashed p-5 text-sm transition-colors " +
            (drag ? "border-accent bg-accent-subtle" : "border-line-strong bg-surface hover:border-accent")
          }
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files);
          }}
          onClick={() => {
            if (progress === null) input.current?.click();
          }}
        >
          {progress !== null ? (
            <>
              <LoaderCircle className="animate-spin text-accent-text" />
              <span role="status">
                {progress === 100 ? "Checking files and database…" : "Uploading " + progress + "%"}
              </span>
              <progress
                aria-label="Upload progress"
                className="h-1.5 w-52 max-w-full accent-[var(--accent)]"
                value={progress}
                max="100"
              />
            </>
          ) : (
            <>
              {error ? (
                <FileWarning className="text-danger" size={28} />
              ) : (
                <UploadCloud size={30} className="text-accent-text" />
              )}
              <span className="font-semibold">{drag ? "Drop to verify" : "Drop a Gosip backup here"}</span>
              <span className="text-xs text-muted">.tar.gz or .tgz</span>
              <span className="mt-1 font-medium text-accent-text">Browse files</span>
            </>
          )}
        </button>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-4 rounded-[20px] bg-surface p-5"
        >
          <motion.div
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 19 }}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-online/15 text-online"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <motion.path
                d="M4 12l5 5L20 6"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.48, delay: 0.08 }}
              />
            </svg>
          </motion.div>
          <div className="min-w-0 flex-1 text-sm">
            <p role="status" className="font-semibold text-online">
              Backup verified
            </p>
            <p className="truncate">{pending.name}</p>
            <p className="text-xs text-muted">
              {formatBytes(pending.size)} · {new Date(pending.created).toLocaleString()}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            title="Discard backup"
            aria-label="Discard backup"
            disabled={busy}
            onClick={() => void action("DELETE")}
          >
            <X />
          </Button>
        </motion.div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-md text-sm text-muted">
          Restoring replaces all current data and briefly pauses activity for everyone.
        </p>
        <Button variant="primary" disabled={!pending || busy} onClick={() => ask(true)}>
          <ArchiveRestore size={16} />
          Apply Restore Now
        </Button>
      </div>
      <ConfirmDialog
        destructive
        open={confirm}
        onOpenChange={ask}
        title="Replace current data?"
        description={
          "Restore " +
          pending?.name +
          " for everyone? Users will return automatically. Accounts or sessions not in this backup may need to sign in again."
        }
        confirmLabel="Restore now"
        onConfirm={() => void action("PATCH")}
      />
    </section>
  );
}
