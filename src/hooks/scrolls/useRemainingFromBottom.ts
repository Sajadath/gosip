import { RefObject, useEffect, useState } from "react";

export default function useRemainingFromBottom(
  ref: RefObject<HTMLElement | null>,
  threshold = 90,
) {
  const [isMoreThanThreshold, setIsMoreThanThreshold] = useState(true);

  useEffect(() => {
    const el = ref?.current;
    if (!el) return;

    const checkRemaining = () => {
      const scrollTop = el.scrollTop;
      const scrollHeight = el.scrollHeight;
      const clientHeight = el.clientHeight;

      const remaining = scrollHeight - (scrollTop + clientHeight);
      setIsMoreThanThreshold(remaining > threshold);
    };

    checkRemaining();

    el.addEventListener("scroll", checkRemaining, { passive: true });
    el.addEventListener("resize", checkRemaining);

    return () => {
      el.removeEventListener("scroll", checkRemaining);
      el.removeEventListener("resize", checkRemaining);
    };
  }, [ref, threshold]);

  return isMoreThanThreshold;
}
