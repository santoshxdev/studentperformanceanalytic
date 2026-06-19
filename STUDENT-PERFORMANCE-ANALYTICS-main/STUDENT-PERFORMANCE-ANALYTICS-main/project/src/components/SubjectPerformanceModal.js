import React, { useEffect, useState } from 'react';
import { getReport } from '../services/api';
import { X, Award, AlertTriangle, TrendingUp, Calendar, ChevronRight } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';

export default function SubjectPerformanceModal({ open, onClose, studentId, subjectId, subjectName }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bestExam, setBestExam] = useState(null);
  const [worstExam, setWorstExam] = useState(null);
  const [avgScore, setAvgScore] = useState(0);

  useEffect(() => {
    if (!open || !studentId || !subjectId) return;

    setLoading(true);
    getReport(studentId)
      .then(({ data }) => {
        // Filter scores for this specific subject
        const subjectScores = data.scores
          .filter(s => s.subject_id === subjectId)
          .sort((a, b) => new Date(a.exam_date) - new Date(b.exam_date));
        
        setHistory(subjectScores);

        if (subjectScores.length > 0) {
          // Find best, worst, average
          let best = subjectScores[0];
          let worst = subjectScores[0];
          let sum = 0;

          subjectScores.forEach(s => {
            if (s.score > best.score) best = s;
            if (s.score < worst.score) worst = s;
            sum += s.score;
          });

          setBestExam(best);
          setWorstExam(worst);
          setAvgScore((sum / subjectScores.length).toFixed(1));
        } else {
          setBestExam(null);
          setWorstExam(null);
          setAvgScore(0);
        }
      })
      .catch((err) => {
        console.error('Error fetching subject performance history:', err);
      })
      .finally(() => setLoading(false));
  }, [open, studentId, subjectId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Overlay */}
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}></div>
      
      {/* Modal Card */}
      <div className="relative glass w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-fadeIn transition-all max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200/50 dark:border-slate-800/50">
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">{subjectName} Performance</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Detailed exam history and trends</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <div className="spinner h-10 w-10"></div>
              <p className="text-sm text-slate-500 animate-pulse">Loading exam history...</p>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12">
              <span className="text-4xl">📭</span>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">No exams recorded for this subject.</p>
            </div>
          ) : (
            <>
              {/* Highlight Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Average */}
                <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100/50 dark:border-indigo-900/30 flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-600/10">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Average</span>
                    <span className="text-lg font-bold text-indigo-700 dark:text-indigo-400">{avgScore}%</span>
                  </div>
                </div>

                {/* Best */}
                <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100/50 dark:border-emerald-900/30 flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/10">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Best Exam</span>
                    <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{bestExam?.score}%</span>
                    <span className="block text-[10px] text-emerald-600 dark:text-emerald-500">{bestExam?.exam_date}</span>
                  </div>
                </div>

                {/* Worst */}
                <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100/50 dark:border-rose-900/30 flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-rose-600 text-white shadow-md shadow-rose-600/10">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Worst Exam</span>
                    <span className="text-lg font-bold text-rose-700 dark:text-rose-400">{worstExam?.score}%</span>
                    <span className="block text-[10px] text-rose-600 dark:text-rose-500">{worstExam?.exam_date}</span>
                  </div>
                </div>
              </div>

              {/* Trend Chart */}
              <div className="p-4 rounded-2xl bg-white/50 dark:bg-slate-900/40 border border-slate-200/50 dark:border-slate-800/50">
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Subject Trend Line</h4>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="exam_date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#94a3b8" />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#6366f1"
                        strokeWidth={3}
                        activeDot={{ r: 8 }}
                        dot={{ r: 4, strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Exam Logs */}
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">All Exam Records</h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/50 dark:border-slate-800/50 rounded-2xl overflow-hidden bg-white/30 dark:bg-slate-900/20">
                  {history.map((record, index) => (
                    <div key={record.id} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50/50 dark:hover:bg-slate-900/20 transition">
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-400">
                          {index + 1}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>{record.exam_date}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold ${record.score >= 60 ? 'text-slate-850 dark:text-slate-100' : 'text-rose-600 dark:text-rose-450'}`}>
                          {record.score}%
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                          record.score >= 85
                            ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600'
                            : record.score >= 60
                            ? 'bg-brand-50 dark:bg-brand-950/20 text-indigo-600'
                            : 'bg-rose-50 dark:bg-rose-950/20 text-rose-600'
                        }`}>
                          {record.score >= 85 ? 'Excellent' : record.score >= 60 ? 'Pass' : 'Fail'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/50 dark:bg-slate-900/40 border-t border-slate-200/50 dark:border-slate-800/50 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Close Details
          </button>
        </div>

      </div>
    </div>
  );
}
