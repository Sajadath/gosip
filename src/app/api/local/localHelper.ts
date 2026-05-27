import { promises as fs } from "fs";
import path from "path";

export interface SavedDataItem {
  id: string;
  value: string;
  name: string;
  date: string;
  downloadAbleContent?: { link: string; filename: string; fileSize?: number };
  replyTo?: {
    id: string;
    name: string;
    chatMessage: string | undefined;
    downloadAbleContentLink: string | undefined;
  };
}

const dataDirectory = path.join(process.cwd(), "../data");
const pvDataDirectory = path.join(process.cwd(), "../data/pv");
const filePath = path.join(dataDirectory, "savedData.json");
const pvFilePath = path.join(dataDirectory, "pv/savedData.json");
const uploadsDirectory = path.join(dataDirectory, "uploads");
const pvUploadsDirectory = path.join(dataDirectory, "pv/uploads");

async function ensureDirectoryExists(pv: boolean): Promise<void> {
  try {
    await fs.access(pv ? pvDataDirectory : dataDirectory, fs.constants.F_OK);
  } catch (error) {
    // @ts-expect-error error type assertion
    if (error?.code === "ENOENT") {
      console.log(
        `Directory ${pv ? pvDataDirectory : dataDirectory} does not exist, creating it...`,
      );
      await fs.mkdir(pv ? pvDataDirectory : dataDirectory, { recursive: true });
      console.log(`Directory ${pv ? pvDataDirectory : dataDirectory} created.`);
    } else {
      throw error;
    }
  }
}

export async function ensureUploadsDirectoryExists(pv: boolean): Promise<void> {
  await ensureDirectoryExists(pv);
  try {
    await fs.access(
      pv ? pvUploadsDirectory : uploadsDirectory,
      fs.constants.F_OK,
    );
  } catch (error) {
    // @ts-expect-error error type assertion
    if (error?.code === "ENOENT") {
      console.log(
        `Uploads directory ${pv ? pvUploadsDirectory : uploadsDirectory} does not exist, creating it...`,
      );
      await fs.mkdir(pv ? pvUploadsDirectory : uploadsDirectory, {
        recursive: true,
      });
      console.log(
        `Uploads directory ${pv ? pvUploadsDirectory : uploadsDirectory} created.`,
      );
    } else {
      throw error;
    }
  }
}

export async function readJsonFile(pv: boolean): Promise<SavedDataItem[]> {
  try {
    await ensureDirectoryExists(pv);

    const data = await fs.readFile(pv ? pvFilePath : filePath, "utf-8");
    if (!data) {
      return [];
    }
    const parsed = JSON.parse(data);

    if (!Array.isArray(parsed)) {
      console.error("JSON file content is not an array, returning empty.");
      return [];
    }

    return parsed;
  } catch (error: unknown) {
    // @ts-expect-error error type assertion
    if (error?.code === "ENOENT") {
      return [];
    }
    console.error(`Error reading ${pv ? pvFilePath : filePath}:`, error);
    throw error;
  }
}

export async function writeJsonFile(data: SavedDataItem[], pv: boolean) {
  await ensureDirectoryExists(pv);

  await fs.writeFile(
    pv ? pvFilePath : filePath,
    JSON.stringify(data, null, 2),
    "utf-8",
  );
}

export function getUploadsDirectory(pv: boolean): string {
  return pv ? pvUploadsDirectory : uploadsDirectory;
}

export async function saveUploadedFile(
  buffer: Buffer,
  originalName: string,
  pv: boolean,
): Promise<string> {
  await ensureUploadsDirectoryExists(pv);

  const parsed = path.parse(originalName);
  // sanitize base name
  const baseName = parsed.name.replace(/[^a-zA-Z0-9-_\.]/g, "-");
  const ext = parsed.ext || "";

  let fileName = `${baseName}${ext}`;
  let dest = path.join(pv ? pvUploadsDirectory : uploadsDirectory, fileName);
  let index = 0;

  // If file exists, append -1, -2 ...
  while (true) {
    try {
      await fs.access(dest, fs.constants.F_OK);
      index++;
      fileName = `${baseName}-${index}${ext}`;
      dest = path.join(pv ? pvUploadsDirectory : uploadsDirectory, fileName);
    } catch (err) {
      // does not exist, safe to write
      break;
    }
  }

  await fs.writeFile(dest, buffer);
  return fileName;
}

export function getUploadedFilePath(filename: string, pv: boolean) {
  return path.join(pv ? pvUploadsDirectory : uploadsDirectory, filename);
}
