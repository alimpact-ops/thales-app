import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

export interface MenuItemDef {
  label?: string;
  shortcut?: string;
  checked?: boolean;
  divider?: boolean;
  onClick?: () => void;
}

export interface MenuGroupDef {
  id: string;
  label: string;
  items: MenuItemDef[];
}

interface TopMenuBarProps {
  menus: MenuGroupDef[];
}

export function TopMenuBar({ menus }: TopMenuBarProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  return (
    <nav ref={barRef} className="relative flex items-center gap-0.5">
      {menus.map((menu) => {
        const isOpen = openMenuId === menu.id;
        return (
          <div key={menu.id} className="relative">
            <button
              type="button"
              onClick={() => setOpenMenuId(isOpen ? null : menu.id)}
              onMouseEnter={() => {
                if (openMenuId && openMenuId !== menu.id) {
                  setOpenMenuId(menu.id);
                }
              }}
              className={`rounded px-2 py-1 text-[11px] transition ${
                isOpen
                  ? 'bg-blue-600 text-white'
                  : 'text-[#e5e5e5] hover:bg-[#383838] hover:text-white'
              }`}
            >
              {menu.label}
            </button>

            {isOpen && (
              <div className="absolute left-0 top-full z-50 mt-1 min-w-[220px] rounded-md border border-[#3e3e3e] bg-[#2a2a2a] py-1 shadow-2xl">
                {menu.items.map((item, idx) =>
                  item.divider ? (
                    <div key={`div_${idx}`} className="my-1 border-t border-[#3e3e3e]" />
                  ) : (
                    <button
                      key={`${menu.id}_${item.label}_${idx}`}
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        item.onClick?.();
                      }}
                      className="flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-[11px] text-[#e5e5e5] hover:bg-blue-600 hover:text-white"
                    >
                      <span className="flex items-center gap-2">
                        <span className="flex w-3.5 items-center justify-center">
                          {item.checked && <Check className="h-3 w-3" />}
                        </span>
                        <span>{item.label}</span>
                      </span>
                      {item.shortcut && (
                        <span className="font-mono text-[10px] opacity-60">{item.shortcut}</span>
                      )}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
