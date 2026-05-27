"use client";

import type { SavedDataItem } from "@/app/api/local/localHelper";
import { useScrollToStore } from "@/stores/reply/useScrollToStore";
import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type UseChatPaginationProps = {
  data: SavedDataItem[] | [];
  step?: number;
  containerRef: RefObject<HTMLDivElement | null>;
};

export function useChatPagination({
  data,
  step = 15,
  containerRef,
}: UseChatPaginationProps) {
  const [visibleCount, setVisibleCount] = useState(step);
  const scrollMessageId = useScrollToStore((state) => state.scrollMessageId);

  const loadingRef = useRef(false);

  // only visible messages
  const visibleData = useMemo(() => {
    return data.slice(-visibleCount);
  }, [data, visibleCount]);

  const loadMore = useCallback(() => {
    const container = containerRef.current;

    if (!container) return;

    if (loadingRef.current) return;

    if (visibleCount >= data.length) return;

    loadingRef.current = true;

    const previousHeight = container.scrollHeight;

    setVisibleCount((prev) => Math.min(prev + step, data.length));

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const newHeight = container.scrollHeight;

        // preserve scroll position
        container.scrollTop = newHeight - previousHeight;

        loadingRef.current = false;
      });
    });
  }, [visibleCount, data.length, step, containerRef]);

  // detect top scroll
  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    const handleScroll = () => {
      if (container.scrollTop <= 20) {
        loadMore();
      }
    };

    container.addEventListener("scroll", handleScroll);

    return () => {
      container.removeEventListener("scroll", handleScroll);
    };
  }, [loadMore, containerRef]);

  useEffect(() => {
    if (!scrollMessageId) return;

    const scrolledIdx = data.findIndex((item) => item.id === scrollMessageId);
    const visibility = data.length - (scrolledIdx + 1);
    if (!visibility || visibility < visibleCount) return;

    const handle = requestAnimationFrame(() => {
      setVisibleCount(visibility);
      loadMore();
    });

    return () => {
      cancelAnimationFrame(handle);
    };
  }, [data, scrollMessageId, visibleCount, loadMore]);

  // initial scroll to bottom
  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    container.scrollTop = container.scrollHeight;
  }, [containerRef]);

  return {
    visibleData,
    hasMore: visibleCount < data.length,
    loadMore,
  };
}
