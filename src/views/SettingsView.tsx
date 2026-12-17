import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Info,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { useStudy } from '../context/StudyContext';
import { BackupInspection } from '../types/study';
import { createBackupJson, inspectBackupJson } from '../utils/storage';

export const SettingsView: React.FC = () => {
  const {
    data,
    updateSettings,
    loadSampleData,
    restoreData,
    clearAllData,
    requestConfirm,
    pushToast,
    requestNotificationPermission,
  } = useStudy();

  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [restoreFilename, setRestoreFilename] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = () => {
    const { filename, content } = createBackupJson(data);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    pushToast({
      type: 'success',
      title: 'Backup exported',
      description: `Downloaded ${filename}`,
    });
  };

  const handleSelectBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFilename(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = inspectBackupJson(text, data);
      setInspection(result);
      if (!result.valid) {
        pushToast({
          type: 'error',
          title: 'Invalid backup file',
          description: result.error,
        });
      }
    };
    reader.onerror = () => {
      setInspection({
        valid: false,
        error: 'Unable to read the selected file.',
        counts: { blocks: 0, exams: 0, focusSessions: 0 },
        conflicts: { matchingBlockIds: 0, matchingExamIds: 0, matchingSessionIds: 0 },
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleMergeRestore = () => {
    if (!inspection?.valid || !inspection.payload) return;
    const totalConflicts =
      inspection.conflicts.matchingBlockIds +
      inspection.conflicts.matchingExamIds +
      inspection.conflicts.matchingSessionIds;

    requestConfirm({
      title: 'Merge backup with current workspace?',
      message:
        `Incoming: ${inspection.counts.blocks} blocks, ${inspection.counts.exams} exams, ${inspection.counts.focusSessions} focus records.\n` +
        (totalConflicts > 0
          ? `${totalConflicts} items share an existing ID and will be updated with the backup version. All other current items remain untouched.`
          : 'No ID conflicts detected. All incoming items will be added alongside your current data.'),
      confirmLabel: 'Merge Backup',
      onConfirm: () => {
        restoreData(inspection.payload!, 'merge');
        setInspection(null);
      },
    });
  };

  const handleReplaceRestore = () => {
    if (!inspection?.valid || !inspection.payload) return;
    requestConfirm({
      title: 'Replace all existing data with backup?',
      message: `This will overwrite your current ${data.blocks.length} blocks, ${data.exams.length} exams, and ${data.focusSessions.length} focus sessions with the contents of "${restoreFilename}".`,
      confirmLabel: 'Replace All Data',
      destructive: true,
      onConfirm: () => {
        restoreData(inspection.payload!, 'replace');
        setInspection(null);
      },
    });
  };

  const handleLoadSample = () => {
    if (data.blocks.length > 0 || data.exams.length > 0) {
      requestConfirm({
        title: 'Load sample exam week?',
        message:
          'Loading the sample exam week will replace your current schedule blocks and exams (your name, dashboard widgets, and clock/calendar preferences stay). Continue?',
        confirmLabel: 'Load Sample Week',
        destructive: true,
        onConfirm: loadSampleData,
      });
    } else {
      loadSampleData();
    }
  };

  const handleClearAll = () => {
    requestConfirm({
      title: 'Clear all DUSTY PLANNER data?',
      message: `This permanently deletes all ${data.blocks.length} schedule blocks, ${data.exams.length} exams, ${data.focusSessions.length} focus session records, and custom widgets/settings from this browser. Export a backup first if you want to keep a copy.`,
      confirmLabel: 'Clear Everything',
      destructive: true,
      onConfirm: clearAllData,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Backups"
        subtitle="Configure calendar preferences, focus defaults, and local JSON backups for DUSTY PLANNER."
      />

      {/* Local Storage Persistence Warning */}
      <div className="card-burgundy flex items-start gap-3 rounded-2xl p-4 text-xs leading-relaxed text-[#E5CFC2]">
        <Info className="h-4 w-4 text-[#FED7B8] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-[#FDF5EE]">Browser-local storage notice: </span>
          DUSTY PLANNER stores all schedules, exams, focus records, custom widgets, and preferences locally in this browser&apos;s <code className="font-mono-tabular text-[#FED7B8]">localStorage</code>. Clearing browser site data or switching browsers/devices will not carry this data automatically. Export regular JSON backups below and keep them saved on your computer.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* General & Calendar Preferences */}
        <section className="card-burgundy rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold text-[#FDF5EE] border-b border-[rgba(254,215,184,0.16)] pb-3">
            Workspace & Calendar
          </h2>

          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
              Your name (used for dashboard greeting)
            </label>
            <input
              id="set-name"
              type="text"
              value={data.settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value })}
              placeholder="Optional — e.g., Alex"
              className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                First day of week
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] p-1">
                <button
                  type="button"
                  onClick={() => updateSettings({ weekStartsOn: 0 })}
                  className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    data.settings.weekStartsOn === 0
                      ? 'bg-[#FED7B8] text-[#3A1214]'
                      : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                  }`}
                >
                  Sunday
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ weekStartsOn: 1 })}
                  className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    data.settings.weekStartsOn === 1
                      ? 'bg-[#FED7B8] text-[#3A1214]'
                      : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                  }`}
                >
                  Monday
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Clock format
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] p-1">
                <button
                  type="button"
                  onClick={() => updateSettings({ clockFormat: '12h' })}
                  className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    data.settings.clockFormat === '12h'
                      ? 'bg-[#FED7B8] text-[#3A1214]'
                      : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                  }`}
                >
                  12-hour
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ clockFormat: '24h' })}
                  className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    data.settings.clockFormat === '24h'
                      ? 'bg-[#FED7B8] text-[#3A1214]'
                      : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                  }`}
                >
                  24-hour
                </button>
              </div>
            </div>
          </div>

          <label className="surface-espresso flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm text-[#FDF5EE] cursor-pointer">
            <span>Collapse navigation sidebar by default</span>
            <input
              type="checkbox"
              checked={data.settings.sidebarCollapsed}
              onChange={(e) => updateSettings({ sidebarCollapsed: e.target.checked })}
              className="h-4 w-4 accent-[#FED7B8]"
            />
          </label>
        </section>

        {/* Focus Timer Defaults */}
        <section className="card-burgundy rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold text-[#FDF5EE] border-b border-[rgba(254,215,184,0.16)] pb-3">
            Focus Timer Defaults
          </h2>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="set-foc" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Focus (min)
              </label>
              <input
                id="set-foc"
                type="number"
                min={1}
                max={180}
                value={data.settings.focusDurationMinutes}
                onChange={(e) =>
                  updateSettings({
                    focusDurationMinutes: Math.max(1, Math.min(180, Number(e.target.value) || 25)),
                  })
                }
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE]"
              />
            </div>

            <div>
              <label htmlFor="set-sb" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Short break (min)
              </label>
              <input
                id="set-sb"
                type="number"
                min={1}
                max={60}
                value={data.settings.shortBreakMinutes}
                onChange={(e) =>
                  updateSettings({
                    shortBreakMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
                  })
                }
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE]"
              />
            </div>

            <div>
              <label htmlFor="set-lb" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Long break (min)
              </label>
              <input
                id="set-lb"
                type="number"
                min={1}
                max={90}
                value={data.settings.longBreakMinutes}
                onChange={(e) =>
                  updateSettings({
                    longBreakMinutes: Math.max(1, Math.min(90, Number(e.target.value) || 15)),
                  })
                }
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE]"
              />
            </div>
          </div>

          <div className="surface-espresso flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
            <div>
              <div className="text-sm text-[#FDF5EE]">Browser desktop notifications</div>
              <div className="text-xs text-[#E5CFC2]/80">
                Notifies when a timer ends while DUSTY PLANNER is open
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (data.settings.browserNotificationsEnabled) {
                  updateSettings({ browserNotificationsEnabled: false });
                  return;
                }
                const p = await requestNotificationPermission();
                if (p === 'granted') updateSettings({ browserNotificationsEnabled: true });
                else {
                  pushToast({
                    type: 'warning',
                    title: 'Notification permission denied or unavailable',
                  });
                }
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                data.settings.browserNotificationsEnabled
                  ? 'bg-[#A7B89C] text-[#2F0C0E] font-semibold'
                  : 'border border-[rgba(254,215,184,0.28)] text-[#FDF5EE] hover:bg-[#59171B]'
              }`}
            >
              {data.settings.browserNotificationsEnabled ? 'Enabled' : 'Enable'}
            </button>
          </div>
        </section>
      </div>

      {/* Backup & Restore */}
      <section className="card-burgundy rounded-2xl p-6 space-y-5">
        <div className="flex flex-col gap-3 border-b border-[rgba(254,215,184,0.16)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
              Backup & Restore
            </h2>
            <p className="mt-0.5 text-xs text-[#E5CFC2]">
              Export your complete DUSTY PLANNER dataset as JSON or restore from a previously exported backup.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON Backup</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleSelectBackupFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-4 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E] transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-[#FED7B8]" />
              <span>Select Backup to Restore</span>
            </button>
          </div>
        </div>

        {/* Restore Inspection Preview */}
        {inspection && (
          <div
            className={`surface-espresso rounded-xl p-4 space-y-3 ${
              inspection.valid ? 'border-[#FED7B8]/45' : 'border-[#F29B9F]/55'
            }`}
          >
            {!inspection.valid ? (
              <div className="flex items-start justify-between gap-3 text-sm text-[#F29B9F]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium">Backup file rejected ({restoreFilename})</div>
                    <div className="mt-0.5 text-xs">{inspection.error}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspection(null)}
                  className="text-xs underline"
                >
                  Dismiss
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#FDF5EE]">
                      Ready to restore: {restoreFilename}
                    </div>
                    <div className="mt-0.5 text-xs text-[#E5CFC2]/80 font-mono-tabular">
                      Schema v{inspection.schemaVersion}
                      {inspection.exportedAt
                        ? ` · Exported ${new Date(inspection.exportedAt).toLocaleString()}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspection(null)}
                    className="text-xs text-[#E5CFC2] hover:text-[#FDF5EE]"
                  >
                    Cancel restore
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[rgba(254,215,184,0.16)] bg-[#59171B]/50 p-2.5">
                    <div className="text-[#E5CFC2]/80">Schedule blocks</div>
                    <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#FDF5EE]">
                      {inspection.counts.blocks}
                    </div>
                    <div className="text-[11px] text-[#FED7B8]">
                      {inspection.conflicts.matchingBlockIds} matching IDs
                    </div>
                  </div>
                  <div className="rounded-lg border border-[rgba(254,215,184,0.16)] bg-[#59171B]/50 p-2.5">
                    <div className="text-[#E5CFC2]/80">Exams</div>
                    <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#FDF5EE]">
                      {inspection.counts.exams}
                    </div>
                    <div className="text-[11px] text-[#FED7B8]">
                      {inspection.conflicts.matchingExamIds} matching IDs
                    </div>
                  </div>
                  <div className="rounded-lg border border-[rgba(254,215,184,0.16)] bg-[#59171B]/50 p-2.5">
                    <div className="text-[#E5CFC2]/80">Focus records</div>
                    <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#FDF5EE]">
                      {inspection.counts.focusSessions}
                    </div>
                    <div className="text-[11px] text-[#FED7B8]">
                      {inspection.conflicts.matchingSessionIds} matching IDs
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#E5CFC2]">
                  <strong>Merge by ID</strong> adds new records and updates records whose stable ID matches the backup without deleting other current items. <strong>Replace All</strong> overwrites your current workspace completely.
                </p>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setInspection(null)}
                    className="rounded-lg border border-[rgba(254,215,184,0.22)] px-3.5 py-1.5 text-xs font-medium text-[#E5CFC2] hover:text-[#FDF5EE]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleMergeRestore}
                    className="rounded-lg bg-[#FED7B8] px-3.5 py-1.5 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999]"
                  >
                    Merge by ID
                  </button>
                  <button
                    type="button"
                    onClick={handleReplaceRestore}
                    className="rounded-lg border border-[#F29B9F]/55 px-3.5 py-1.5 text-xs font-semibold text-[#F29B9F] hover:bg-[#F29B9F]/15"
                  >
                    Replace All Data
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Sample Data & Danger Zone */}
        <div className="flex flex-col gap-3 border-t border-[rgba(254,215,184,0.16)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#E5CFC2]/85">
            Current stored dataset: {data.blocks.length} blocks, {data.exams.length} exams,{' '}
            {data.focusSessions.length} focus sessions.
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-3.5 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E] transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#FED7B8]" />
              <span>Load Sample Exam Week</span>
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F29B9F]/55 px-3.5 py-2 text-xs font-medium text-[#F29B9F] hover:bg-[#F29B9F]/15 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All Data</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
