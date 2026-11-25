import React from 'react';
import { Keyboard, Command, ArrowUpDown, CornerDownLeft, X } from 'lucide-react';
import Modal from './ui/Modal';

const SHORTCUT_GROUPS = [
  {
    title: 'Global Navigation',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], description: 'Open Command Bar & live student search', icon: Command },
      { keys: ['?'], description: 'Open this Keyboard Shortcuts cheatsheet', icon: Keyboard },
      { keys: ['Esc'], description: 'Close active modal, drawer, or command bar', icon: X },
    ],
  },
  {
    title: 'Tables & DataGrids',
    items: [
      { keys: ['j', 'k'], description: 'Move selection down / up across table rows', icon: ArrowUpDown },
      { keys: ['Enter'], description: 'Open selected row details drawer', icon: CornerDownLeft },
      { keys: ['Tab'], description: 'Cycle controls inside open modal or drawer', icon: Keyboard },
    ],
  },
];

const KeyboardShortcutsModal = ({ isOpen, onClose }) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Keyboard Shortcuts"
      subtitle="Navigate AttendEase faster with power-user keybindings"
      size="md"
    >
      <div className="space-y-5">
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.title} className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {group.title}
            </h4>
            <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/40 overflow-hidden">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.description}
                    className="flex items-center justify-between gap-4 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-xs font-medium text-ink truncate">
                        {item.description}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-2 py-0.5 text-[11px] font-mono font-semibold text-ink bg-surface border border-line rounded-md shadow-xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};

export default KeyboardShortcutsModal;
