import React from "react";
import { Calendar, Ticket, Info, Link2 } from "lucide-react";

export default function ERPFloatingDock({ onActionClick }) {
  const dockItems = [
    { id: "calendar", icon: Calendar, label: "Academic Calendar & Timetable" },
    { id: "tickets", icon: Ticket, label: "Absence Proofs & Requests" },
    { id: "info", icon: Info, label: "Institutional Information" },
    { id: "links", icon: Link2, label: "Quick Portal Links" },
  ];

  return (
    <div className="fixed right-3 top-1/2 -translate-y-1/2 z-40 flex flex-col gap-1.5 p-1.5 bg-surface/90 backdrop-blur-md border border-line/80 rounded-full shadow-card">
      {dockItems.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onActionClick && onActionClick(item.id)}
            title={item.label}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-all duration-150 group relative cursor-pointer"
          >
            <Icon className="w-4 h-4" />
            <span className="absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-ink text-surface text-[11px] font-semibold whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity duration-150 shadow-card border border-line-strong">
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
