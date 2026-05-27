import type { DataBaseEnvironment } from "@/app/page";
import apiUrls from "@/lib/apiUrl/apiUrls";
import {
  deleteText,
  getSavedData,
  saveTheText,
  uploadFile,
} from "@/lib/Cruds/chat/apis";
import { useReplyStore } from "@/stores/reply/useReplyStore";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, type Dispatch, type SetStateAction } from "react";
import { toast } from "react-toastify";

type useChatArgObject = {
  dbEnvironment: DataBaseEnvironment;
  input: string;
  senderName: string;
  pv?: boolean;
  selectedFiles: File[];
  setFetchTry: Dispatch<SetStateAction<number>>;
  setNewMessageSent: Dispatch<SetStateAction<boolean>>;
  setInput: Dispatch<SetStateAction<string>>;
  setUploadProgress: Dispatch<SetStateAction<number>>;
  setIsUploading: Dispatch<SetStateAction<boolean>>;
  setSelectedFiles: Dispatch<SetStateAction<File[]>>;
};

export default function useChat({
  dbEnvironment,
  input,
  senderName,
  pv,
  selectedFiles,
  setFetchTry,
  setNewMessageSent,
  setInput,
  setUploadProgress,
  setIsUploading,
  setSelectedFiles,
}: useChatArgObject) {
  const { getTextsUrl, saveTextUrl, deleteTextUrl, uploadFileUrl } = apiUrls(
    dbEnvironment,
    pv,
  );

  const { isReplying, replyObject, setReplyTo } = useReplyStore(
    (state) => state,
  );

  const {
    data,
    isLoading: isLoadingTexts,
    isFetching,
    refetch,
    error,
  } = useQuery({
    queryFn: () => getSavedData({ getTextsUrl, setFetchTry }),
    queryKey: ["savedData"],
    retry: 0,
    refetchInterval: dbEnvironment === "db" ? 15000 : 5000,
    refetchIntervalInBackground: true,
  });

  const { mutate: saveTextInServerMutate, isPending: isSavingTheText } =
    useMutation({
      mutationFn: () =>
        saveTheText({
          input,
          saveTextUrl,
          setNewMessageSent,
          senderName,
          isReplying,
          replyObject,
        }),
      onSuccess: () => {
        setInput("");
        setReplyTo(false, undefined);
        refetch();
      },
    });

  const { mutate: deleteTextInServer, isPending: isDeletingTheText } =
    useMutation({
      mutationFn: (id: string) =>
        deleteText({ id, deleteTextUrl, setInput, refetch }),
      onSuccess: () => {
        refetch();
        toast.success("Message deleted successfully", {
          position: "top-center",
          autoClose: 5000,
          hideProgressBar: false,
          closeOnClick: false,
          pauseOnHover: true,
          draggable: true,
          progress: undefined,
          theme: "dark",
        });
      },
    });

  const cancelRef = useRef<null | (() => void)>(null);

  const { mutate: uploadMutate } = useMutation({
    mutationFn: async ({
      file,
      text,
      onProgress,
    }: {
      file?: File;
      text?: string;
      onProgress?: (p: number) => void;
    }) => {
      const upload = uploadFile({
        file,
        text,
        onProgress,
        infos: { name: senderName, uploadFileUrl },
        isReplying,
        replyObject,
      });
      cancelRef.current = upload.cancel;
      return upload.promise;
    },

    onMutate: () => {
      setIsUploading(true);
      setUploadProgress(0);
    },

    onSuccess: () => {
      setIsUploading(false);
      setUploadProgress(0);
      if (selectedFiles.length <= 1) {
        setSelectedFiles([]);
        setInput("");
        setReplyTo(false, undefined);
      } else {
        setSelectedFiles((prev) => prev.slice(1));
      }
      refetch();
      toast.success("File uploaded successfully", { position: "top-center" });
      cancelRef.current = null;
    },

    onError: (err) => {
      setIsUploading(false);
      setUploadProgress(0);
      toast.error(err?.toString?.() || "Upload failed");
      cancelRef.current = null;
    },
  });

  const cancelUpload = () => {
    cancelRef.current?.();
    cancelRef.current = null;
    setIsUploading(false);
    setUploadProgress(0);
  };

  // const sortedData = data?.sort((a, b) => Number(a.id) - Number(b.id));

  return {
    data,
    // sortedData,
    error,
    isLoadingTexts,
    deleteTextInServer,
    isDeletingTheText,
    isFetching,
    uploadMutate,
    saveTextInServerMutate,
    isSavingTheText,
    cancelUpload,
  };
}
