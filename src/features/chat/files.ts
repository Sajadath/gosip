"use client";

import { sileo } from "sileo";
import { LIMITS } from "@/shared/chat";
import { fileKind, formatBytes } from "@/shared/files";
import { createId } from "@/shared/id";

export interface StagedFile {
  id: string;
  file: File;
  previewUrl?: string;
}

function renamePasted(file: File) {
  if (!/^image\.(png|jpe?g|gif|webp)$/i.test(file.name)) return file;
  const ext = file.name.split(".").pop();
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return new File([file], `pasted-${stamp}.${ext}`, { type: file.type, lastModified: file.lastModified });
}

/** Validates picked/dropped/pasted files and wraps them with a preview URL for images. */
export function stageFiles(files: Iterable<File>): StagedFile[] {
  const accepted: StagedFile[] = [];
  for (const raw of files) {
    if (raw.size > LIMITS.maxUploadBytes) {
      sileo.error({
        title: "File too large",
        description: `"${raw.name}" is ${formatBytes(raw.size)}. The limit is ${formatBytes(LIMITS.maxUploadBytes)}.`,
      });
      continue;
    }
    const file = renamePasted(raw);
    accepted.push({
      id: createId(),
      file,
      previewUrl: fileKind(file.name, file.type) === "image" ? URL.createObjectURL(file) : undefined,
    });
  }
  return accepted;
}

export function releaseStaged(files: StagedFile[]) {
  for (const staged of files) if (staged.previewUrl) URL.revokeObjectURL(staged.previewUrl);
}
