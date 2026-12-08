"use client";

import React, { useEffect } from "react";

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  divider?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export default function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  useEffect(() => {
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const left = typeof window !== "undefined" ? Math.min(x, window.innerWidth - 190) : x;
  const top = typeof window !== "undefined" ? Math.min(y, window.innerHeight - items.length * 32 - 16) : y;

  return (
    <div
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-xl text-xs"
    >
      {items.map((item, idx) => (
        <React.Fragment key={idx}>
          {item.divider && <div className="my-1 border-t border-slate-100" />}
          <button
            onClick={() => {
              item.onClick();
              onClose();
            }}
            className={`flex w-full items-center px-3 py-1.5 text-left font-medium transition ${
              item.danger
                ? "text-red-600 hover:bg-red-50"
                : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"
            }`}
          >
            {item.label}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
