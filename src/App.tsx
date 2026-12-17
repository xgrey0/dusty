import React, { useState } from 'react';
import { AlertCircle, Menu } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ExamEditorModal } from './components/ExamEditorModal';
import { ScheduleEditorModal } from './components/ScheduleEditorModal';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { StudyProvider, useStudy } from './context/StudyContext';
import { CalendarView } from './views/CalendarView';
import { DashboardView } from './views/DashboardView';
import { ExamsView } from './views/ExamsView';
import { FocusTimerView } from './views/FocusTimerView';
import { ProgressView } from './views/ProgressView';
import { ScheduleView } from './views/ScheduleView';
import { SettingsView } from './views/SettingsView';

const WorkspaceShell: React.FC = () => {
  const { activeSection, storageError } = useStudy();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderView = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'schedule':
        return <ScheduleView />;
      case 'calendar':
        return <CalendarView />;
      case 'exams':
        return <ExamsView />;
      case 'timer':
        return <FocusTimerView />;
      case 'progress':
        return <ProgressView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#D8C3B0] text-[#3A1214]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[rgba(254,215,184,0.16)] bg-[#59171B] px-4 py-3 text-[#FDF5EE] lg:hidden">
          <div className="font-display text-base font-semibold tracking-tight text-[#FDF5EE]">
            DUSTY PLANNER
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-[rgba(254,215,184,0.28)] p-2 text-[#FDF5EE] hover:bg-[#2F0C0E]"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {/* Storage Error Banner if localStorage fails */}
        {storageError && (
          <div className="border-b border-[#F29B9F]/40 bg-[#2F0C0E] px-6 py-2.5 text-xs text-[#F29B9F] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{storageError}</span>
          </div>
        )}

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[1360px]">{renderView()}</div>
        </main>
      </div>

      {/* Shared Modals & Notifications */}
      <ScheduleEditorModal />
      <ExamEditorModal />
      <ConfirmDialog />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <StudyProvider>
      <WorkspaceShell />
    </StudyProvider>
  );
}
