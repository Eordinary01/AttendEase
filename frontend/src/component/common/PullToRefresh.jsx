import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';

export default function PullToRefresh({
  children,
  onRefresh,
  loading = false,
  pullThreshold = 60,
  className = '',
}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const startY = useRef(0);
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !('ontouchstart' in window)) return;

    const handleTouchStart = (e) => {
      if (window.scrollY === 0 || (el.scrollTop !== undefined && el.scrollTop === 0)) {
        startY.current = e.touches[0].clientY;
        setIsPulling(true);
      }
    };

    const handleTouchMove = (e) => {
      if (!isPulling) return;
      const currentY = e.touches[0].clientY;
      const diff = currentY - startY.current;
      if (diff > 0 && window.scrollY <= 0) {
        // Apply friction
        const distance = Math.min(diff * 0.45, pullThreshold * 1.5);
        setPullDistance(distance);
      }
    };

    const handleTouchEnd = async () => {
      if (!isPulling) return;
      setIsPulling(false);
      if (pullDistance >= pullThreshold && onRefresh && !loading) {
        await onRefresh();
      }
      setPullDistance(0);
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });
    el.addEventListener('touchend', handleTouchEnd);

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isPulling, pullDistance, pullThreshold, onRefresh, loading]);

  const rotation = Math.min((pullDistance / pullThreshold) * 360, 360);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Pull Indicator */}
      {(pullDistance > 0 || loading) && (
        <div
          style={{ height: `${loading ? 44 : pullDistance}px` }}
          className="flex items-center justify-center overflow-hidden transition-all duration-150 text-primary"
        >
          <RefreshCw
            className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`}
            style={{ transform: loading ? undefined : `rotate(${rotation}deg)` }}
          />
        </div>
      )}
      {children}
    </div>
  );
}
