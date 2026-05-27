function ChatMessage({
  message,
  isImage,
}: {
  message: string;
  isImage: boolean;
}) {
  return (
    <p
      dir="auto"
      className={`wrap-break-word max-w-full ${isImage ? "bg-secondary/5 rounded-xl my-1 border-secondary/20 border" : ""} px-3 py-1 text-sm transition-all  duration-500 text-primarry min-w-25 whitespace-pre-wrap`}
    >
      {typeof message === "string" ? message : JSON.stringify(message)}
    </p>
  );
}

export default ChatMessage;
