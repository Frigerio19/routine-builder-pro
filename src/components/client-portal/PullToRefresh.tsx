import { useRef, useState, useEffect } from "react";
import { Loader2 } from "lucide-react";

interface Props {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
}

const THRESHOLD = 70;
const MAX_PULL = 110;

export default function PullToRefresh({ onRefresh, children }: Props) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const active = useRef(false);

  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || refreshing) return;
      startY.current = e.touches[0].clientY;
      active.current = true;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!active.current || startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy > 0) {
        // resistance curve
        const resisted = Math.min(MAX_PULL, dy * 0.5);
        setPull(resisted);
      }
    };
    const onTouchEnd = async () => {
      if (!active.current) return;
      active.current = false;
      if (pull >= THRESHOLD) {
        setRefreshing(true);
        setPull(50);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
          setPull(0);
        }
      } else {
        setPull(0);
      }
      startY.current = null;
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [pull, refreshing, onRefresh]);

  const progress = Math.min(1, pull / THRESHOLD);

  return (
    <>
      <div
        className="fixed top-0 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex items-center justify-center"
        style={{
          width: 44,
          height: 44,
          transform: `translate(-50%, ${Math.max(-44, pull - 50)}px)`,
          opacity: refreshing ? 1 : progress,
          transition: refreshing ? "transform 0.2s" : pull === 0 ? "transform 0.3s, opacity 0.3s" : "none",
        }}
      >
        <div
          className="w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md"
          style={{
            backgroundColor: "rgba(255,255,255,0.92)",
            border: "1px solid rgba(214,207,200,0.7)",
            boxShadow: "0 6px 20px -8px rgba(45,45,45,0.18)",
          }}
        >
          {refreshing ? (
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: "#B5838D" }} />
          ) : (
            <div
              className="h-5 w-5 rounded-full border-2"
              style={{
                borderColor: "#B5838D",
                borderTopColor: "transparent",
                transform: `rotate(${progress * 360}deg)`,
                transition: "transform 0.1s",
              }}
            />
          )}
        </div>
      </div>
      <div
        style={{
          transform: `translateY(${pull}px)`,
          transition: pull === 0 || refreshing ? "transform 0.3s" : "none",
        }}
      >
        {children}
      </div>
    </>
  );
}
