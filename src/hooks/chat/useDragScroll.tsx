import { RefObject, useEffect, useState, useRef } from "react";

export function useDragScroll(ref: RefObject<HTMLElement | null>) {
  const [isDragging, setIsDragging] = useState(false);
  const startPoint = useRef({ x: 0, y: 0 });
  const startScroll = useRef({ top: 0, left: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;

      // Check if the clicked element is the container itself or has no children at that point
      // This allows clicking on padding/empty areas but not on interactive children
      const isContainerDirect = e.target === element;
      const isPaddingArea =
        element.contains(e.target as Node) &&
        (e.target as HTMLElement).parentElement === element;

      if (!isContainerDirect && !isPaddingArea) return;

      setIsDragging(true);
      startPoint.current = { x: e.clientX, y: e.clientY };
      startScroll.current = {
        top: element.scrollTop,
        left: element.scrollLeft,
      };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;

      const deltaY = e.clientY - startPoint.current.y;
      const deltaX = e.clientX - startPoint.current.x;

      element.scrollTop = startScroll.current.top - deltaY;
      element.scrollLeft = startScroll.current.left - deltaX;
    };

    const onMouseUp = () => {
      setIsDragging(false);
    };

    element.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      element.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [ref, isDragging]);

  return { isDragging };
}
