import { useEffect, useRef } from "react";

interface UseInputResizeScrollProps {
  inputHeight: number;
  isScrolledToBottom: boolean;
  scrollToLastMessage: (behavior: "smooth" | "instant" | "auto") => void;
}

const useInputResizeScroll = ({
  inputHeight,
  isScrolledToBottom,
  scrollToLastMessage,
}: UseInputResizeScrollProps) => {
  const prevInputHeightRef = useRef<number>(inputHeight);

  useEffect(() => {
    console.log({ inputHeight, prevInputHeightRef });

    // Check if inputHeight has changed from previous state
    if (inputHeight !== prevInputHeightRef.current) {
      // Update the ref with the new value
      prevInputHeightRef.current = inputHeight;

      // If scrolled to bottom, scroll to last message
      if (isScrolledToBottom) {
        scrollToLastMessage("instant");
      }
    }
  }, [inputHeight, isScrolledToBottom, scrollToLastMessage]);
};

export default useInputResizeScroll;
