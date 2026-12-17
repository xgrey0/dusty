import React, { useMemo, useState } from 'react';
import { GraduationCap, Plus, X } from 'lucide-react';
import { ExamCard } from '../components/ExamCard';
import { PageHeader } from '../components/PageHeader';
import { ScheduleBlockItem } from '../components/ScheduleBlockItem';
import { useStudy } from '../context/StudyContext';
import {
  getExamTargetTimestampMs,
  isExamUpcoming,
  sortBlocksChronologically,
} from '../utils/dateUtils';

export const ExamsView: React.FC = () => {
  const { data, nowMs, openCreateExamModal, openCreateBlockModal } = useStudy();
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);

  const { upcomingExams, pastExams } = useMemo(() => {
    const upcoming = data.exams
      .filter((e) => isExamUpcoming(e, nowMs))
      .sort((a, b) => getExamTargetTimestampMs(a) - getExamTargetTimestampMs(b));
    const past = data.exams
      .filter((e) => !isExamUpcoming(e, nowMs))
      .sort((a, b) => getExamTargetTimestampMs(b) - getExamTargetTimestampMs(a));
    return { upcomingExams: upcoming, pastExams: past };
  }, [data.exams, nowMs]);

  const inspectedExam = useMemo(
    () => data.exams.find((e) => e.id === selectedExamId) || null,
    [data.exams, selectedExamId]
  );

  const inspectedBlocks = useMemo(() => {
    if (!inspectedExam) return [];
    return sortBlocksChronologically(
      data.blocks.filter((b) => b.examId === inspectedExam.id)
    );
  }, [data.blocks, inspectedExam]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exam Manager"
        subtitle="Track upcoming exam dates, live countdowns, passing thresholds, and linked preparation blocks."
        actions={
          <button
            type="button"
            onClick={openCreateExamModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#59171B] px-3.5 py-2 text-xs font-semibold text-[#FDF5EE] shadow-sm hover:bg-[#3A1012] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#FED7B8]" />
            <span>Add Exam</span>
          </button>
        }
      />

      {data.exams.length === 0 ? (
        <div className="card-burgundy rounded-2xl p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#FED7B8]/30 bg-[#2F0C0E] text-[#FED7B8]">
            <GraduationCap className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-[#FDF5EE]">
            No exams added yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#E5CFC2]">
            Add your upcoming exams to monitor live countdowns, passing mark targets, and remaining study sessions.
          </p>
          <button
            type="button"
            onClick={openCreateExamModal}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add First Exam</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Inspected Exam Linked Blocks Drawer */}
          {inspectedExam && (
            <section className="card-burgundy-hero rounded-2xl border-[#FED7B8]/40 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#FED7B8]">
                    Linked Schedule Sessions
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-[#FDF5EE]">
                    {inspectedExam.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openCreateBlockModal({
                        defaultSubject: inspectedExam.subject,
                        defaultExamId: inspectedExam.id,
                        defaultActivityType: 'revision',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[rgba(254,215,184,0.28)] px-2.5 py-1.5 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#FED7B8]" />
                    <span>Add Session</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedExamId(null)}
                    aria-label="Close linked sessions"
                    className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {inspectedBlocks.length === 0 ? (
                <p className="text-xs text-[#E5CFC2]">
                  No study blocks are linked to this exam yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {inspectedBlocks.map((b) => (
                    <ScheduleBlockItem key={b.id} block={b} showDate compact />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Upcoming Exams */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-[rgba(89,23,27,0.2)] pb-2">
              <h2 className="font-display text-xl font-semibold text-[#3A1214]">
                Upcoming Exams ({upcomingExams.length})
              </h2>
            </div>

            {upcomingExams.length === 0 ? (
              <p className="card-burgundy rounded-2xl p-6 text-sm text-[#E5CFC2]">
                All recorded exams have passed. Add a new exam date above.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {upcomingExams.map((exam, idx) => (
                  <div key={exam.id} className={idx === 0 ? 'lg:col-span-2' : ''}>
                    <ExamCard
                      exam={exam}
                      isFeatured={idx === 0}
                      onSelectExamBlocks={(id) => setSelectedExamId(id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Past / Completed Exams */}
          {pastExams.length > 0 && (
            <section className="space-y-3">
              <div className="border-b border-[rgba(89,23,27,0.2)] pb-2">
                <h2 className="font-display text-lg font-semibold text-[#59171B]">
                  Past Exams ({pastExams.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 opacity-90">
                {pastExams.map((exam) => (
                  <ExamCard
                    key={exam.id}
                    exam={exam}
                    onSelectExamBlocks={(id) => setSelectedExamId(id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
