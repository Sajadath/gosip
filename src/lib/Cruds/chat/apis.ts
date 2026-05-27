import { SavedDataItem } from "@/app/api/local/localHelper";
import { ReplyObject } from "@/stores/reply/useReplyStore";
import { Dispatch, SetStateAction } from "react";
import { toast } from "react-toastify";

export const getSavedData = async ({
  getTextsUrl,
  setFetchTry,
}: {
  getTextsUrl: string;
  setFetchTry: Dispatch<SetStateAction<number>>;
}) => {
  const res = await fetch(getTextsUrl);
  const data: SavedDataItem[] = await res.json();
  setFetchTry((prev) => prev + 1);
  return data;
};

export const saveTheText = async ({
  input,
  saveTextUrl,
  senderName,
  setNewMessageSent,
  isReplying,
  replyObject,
}: {
  input: string;
  saveTextUrl: string;
  senderName: string;
  setNewMessageSent: Dispatch<SetStateAction<boolean>>;
  isReplying: boolean;
  replyObject: ReplyObject;
}) => {
  if (!input) return;

  try {
    const res = await fetch(saveTextUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        value: input,
        name: senderName,
        replyTo: (isReplying
          ? replyObject
          : undefined) as SavedDataItem["replyTo"],
      }),
    });
    const result = await res.json();
    if (!res.ok) {
      console.error(result);
      toast.error(result?.error || "something went wrong", {
        position: "top-center",
        autoClose: 5000,
        hideProgressBar: false,
        closeOnClick: false,
        pauseOnHover: true,
        draggable: true,
        progress: undefined,
        theme: "dark",
      });
    }
    setNewMessageSent(true);
  } catch (error) {
    console.error(error);
    if (error instanceof Error)
      toast.error(error?.message || "something went Wrong");
  }
};

export const deleteText = async ({
  id,
  deleteTextUrl,
  setInput,
  refetch,
}: {
  id: string;
  deleteTextUrl: string;
  setInput: Dispatch<SetStateAction<string>>;
  refetch: () => void;
}) => {
  try {
    const res = await fetch(deleteTextUrl, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });

    const result = await res.json();

    if (result.success) {
      setInput("");
      refetch();
    }
  } catch (error) {
    console.error(error);
    if (error instanceof Error)
      toast.error(error?.message || "something went Wrong");
  }
};

export const uploadFile = ({
  file,
  text,
  onProgress,
  infos,
  isReplying,
  replyObject,
}: {
  file?: File;
  text?: string;
  onProgress?: (p: number) => void;
  infos: { uploadFileUrl: string; name: string };
  isReplying: boolean;
  replyObject: ReplyObject;
}) => {
  const xhr = new XMLHttpRequest();

  const promise = new Promise((resolve, reject) => {
    try {
      const form = new FormData();
      if (file) form.append("file", file);
      if (text) form.append("text", text);
      if (isReplying)
        form.append(
          "replyTo",
          JSON.stringify(
            (isReplying ? replyObject : undefined) as SavedDataItem["replyTo"],
          ),
        );

      form.append("name", infos.name);

      xhr.open("POST", infos.uploadFileUrl);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onProgress?.(e.loaded / e.total);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText));
        } else {
          reject(xhr.responseText);
        }
      };

      xhr.onerror = () => reject(new Error("Upload failed"));

      xhr.send(form);
    } catch (err) {
      reject(err);
    }
  });

  return {
    promise,
    cancel: () => xhr.abort(),
  };
};
