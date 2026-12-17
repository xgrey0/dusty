import React from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  LayoutDashboard,
  ListTodo,
  Settings,
  X,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { NavSection } from '../types/study';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'schedule', label: 'Schedule', icon: ListTodo },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'exams', label: 'Exams', icon: GraduationCap },
  { id: 'timer', label: 'Focus Timer', icon: Clock },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { activeSection, setActiveSection, data, updateSettings, timer } = useStudy();
  const collapsed = data.settings.sidebarCollapsed;

  const handleSelect = (id: NavSection) => {
    setActiveSection(id);
    onCloseMobile();
  };

  const renderContent = (isDrawer: boolean) => {
    const isCompact = !isDrawer && collapsed;
    return (
      <div
        className="flex h-full flex-col border-r border-[rgba(254,215,184,0.16)]"
        style={{ background: 'linear-gradient(180deg, #59171B 0%, #2F0C0E 100%)' }}
      >
        {/* Brand Header */}
        <div
          className={`flex items-center border-b border-[rgba(254,215,184,0.14)] px-4 py-4 ${
            isCompact ? 'justify-center' : 'justify-between gap-3'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FED7B8]/30 bg-[#2F0C0E]/80 text-[#FED7B8] shadow-sm">
              <BookOpen className="h-4 w-4" />
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <div className="font-display text-base font-semibold tracking-tight text-[#FDF5EE] truncate">
                  DUSTY PLANNER
                </div>
                <div className="text-[11px] text-[#E5CFC2]/80 truncate">Personal Study Desk</div>
              </div>
            )}
          </div>

          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E]/60 hover:text-[#FDF5EE] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={() => updateSettings({ sidebarCollapsed: true })}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E]/60 hover:text-[#FDF5EE] transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary Navigation" className="flex-1 space-y-1.5 px-3 py-4 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const timerRunningHere = item.id === 'timer' && timer.status === 'running';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={isCompact ? item.label : undefined}
                className={`group flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isCompact ? 'justify-center' : 'justify-between gap-3'
                } ${
                  active
                    ? 'bg-[#FED7B8] text-[#3A1214] shadow-sm'
                    : 'text-[#FDF5EE]/85 border border-transparent hover:bg-[#2F0C0E]/55 hover:text-[#FDF5EE]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#59171B]' : 'text-[#E5CFC2]/80 group-hover:text-[#FED7B8]'
                    }`}
                  />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </span>
                {!isCompact && timerRunningHere && (
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      active ? 'text-[#59171B]' : 'text-[#FED7B8]'
                    }`}
                  >
                    {Math.floor(timer.remainingSeconds / 60)}:
                    {String(timer.remainingSeconds % 60).padStart(2, '0')}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Expand / Summary */}
        <div className="border-t border-[rgba(254,215,184,0.14)] p-3">
          {isCompact ? (
            <button
              type="button"
              onClick={() => updateSettings({ sidebarCollapsed: false })}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="flex w-full items-center justify-center rounded-lg p-2 text-[#E5CFC2] hover:bg-[#2F0C0E]/60 hover:text-[#FDF5EE] transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="px-1.5 py-0.5 text-xs text-[#E5CFC2]/80 flex items-center justify-between">
              <span>Saved locally</span>
              <span className="font-mono-tabular text-[#FED7B8]">
                {data.blocks.length} blk · {data.exams.length} exm
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[70px]' : 'w-[252px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#2F0C0E]/75"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
};
