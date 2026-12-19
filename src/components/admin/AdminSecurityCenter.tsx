import React, { useState } from 'react';
import { ShieldCheck, Play, FileSearch, Bot, X } from 'lucide-react';
import { auth } from '../../firebase';
import type { SecurityAuditLog, SecurityScanReport } from '../../types';
import { SECURITY_CHECKS_META, formatDateTime } from '../../lib/constants';
import { saveSecurityReport } from '../../lib/firestoreService';

interface AdminSecurityCenterProps {
  reports: SecurityScanReport[];
  auditLogs: SecurityAuditLog[];
  aiConfigured: boolean | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminSecurityCenter: React.FC<AdminSecurityCenterProps> = ({
  reports,
  auditLogs,
  aiConfigured,
  onRefresh,
  onNotify,
}) => {
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<SecurityScanReport | null>(null);
  const [aiQuestion, setAiQuestion] = useState('Summarize the highest priority items and recommend fixes.');
  const [aiReply, setAiReply] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const reportById = new Map(reports.map((r) => [r.checkId, r]));

  const runCheck = async (checkId: SecurityScanReport['checkId']) => {
    const user = auth.currentUser;
    if (!user) return;
    setScanningId(checkId);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/security/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ checkId }),
      });
      const data = (await resp.json()) as { report?: SecurityScanReport; error?: string };
      if (!resp.ok || !data.report) {
        throw new Error(data.error || 'Security scan failed.');
      }
      await saveSecurityReport(data.report);
      await onRefresh();
      setActiveReport(data.report);
      onNotify(`${data.report.auditName} completed.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Scan failed.', 'error');
    } finally {
      setScanningId(null);
    }
  };

  const askSecurityAi = async () => {
    if (!activeReport || !auth.currentUser) return;
    setAiBusy(true);
    setAiReply('');
    try {
      const idToken = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/ai/security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          prompt: aiQuestion,
          report: activeReport,
          useDemo: aiConfigured === false,
        }),
      });
      const data = (await resp.json()) as { reply?: string; error?: string };
      if (!resp.ok) throw new Error(data.error || 'AI explanation unavailable.');
      setAiReply(data.reply || '');
    } catch (err) {
      setAiReply(err instanceof Error ? err.message : 'Error requesting AI analysis.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-display font-bold text-zinc-100 flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[#A3FF12]" />
          The Five Checks — Security Center
        </h2>
        <p className="text-xs text-zinc-400">
          Executes real static analysis against workspace source files on the server with redacted evidence. External CLI tools are noted transparently when unavailable.
        </p>
      </div>

      {/* Five Check Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {SECURITY_CHECKS_META.map((meta) => {
          const rep = reportById.get(meta.id);
          const isScanning = scanningId === meta.id;
          const statusLabel = isScanning ? 'Scanning' : rep?.status || 'Not Scanned';

          return (
            <div
              key={meta.id}
              className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono text-zinc-500">{meta.code} · {meta.basis}</p>
                  <h3 className="text-xl font-display font-bold text-zinc-100 mt-0.5">{meta.name}</h3>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    statusLabel === 'Passed'
                      ? 'text-[#A3FF12]'
                      : statusLabel === 'Critical Issues'
                        ? 'text-red-400'
                        : statusLabel === 'Issues Found' || statusLabel === 'Scanning'
                          ? 'text-orange-400'
                          : 'text-zinc-500'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>

              <p className="text-xs text-zinc-400 leading-relaxed">{meta.description}</p>

              <div className="grid grid-cols-4 gap-2 py-2.5 border-y border-zinc-800 text-center tabular-nums">
                <div>
                  <p className="text-[10px] text-zinc-500">Crit</p>
                  <p className="font-mono text-sm font-semibold text-red-400">{rep?.criticalCount ?? 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">High</p>
                  <p className="font-mono text-sm font-semibold text-orange-400">{rep?.highCount ?? 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Med</p>
                  <p className="font-mono text-sm font-semibold text-amber-300">{rep?.mediumCount ?? 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Low</p>
                  <p className="font-mono text-sm font-semibold text-zinc-300">{rep?.lowCount ?? 0}</p>
                </div>
              </div>

              <p className="text-[11px] text-zinc-500">
                Last scan: {rep ? formatDateTime(rep.scannedAt) : 'Not scanned yet'}
                {rep ? ` · ${rep.findingsCount} notes` : ''}
              </p>

              <div className="flex items-center gap-2 mt-auto pt-1">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => runCheck(meta.id)}
                  className="flex-1 h-9 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isScanning ? 'Scanning...' : 'Run Audit'}
                </button>
                <button
                  type="button"
                  disabled={!rep}
                  onClick={() => {
                    if (rep) {
                      setActiveReport(rep);
                      setAiReply('');
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <FileSearch className="w-3.5 h-3.5" />
                  Report
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Report Modal */}
      {activeReport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#111115] border border-zinc-800 rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-zinc-500">
                  {activeReport.checkId.toUpperCase()} · Initiated by {activeReport.initiatedBy} · {formatDateTime(activeReport.scannedAt)}
                </p>
                <h3 className="text-2xl font-display font-bold text-zinc-100 mt-0.5">
                  {activeReport.auditName}
                </h3>
                <p className="text-xs text-zinc-400 mt-1">{activeReport.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReport(null)}
                className="w-9 h-9 rounded-lg hover:bg-zinc-800 flex items-center justify-center text-zinc-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeReport.externalToolNote && (
              <p className="text-xs text-zinc-400 bg-[#09090B] border border-zinc-800 rounded-xl px-3.5 py-2.5">
                {activeReport.externalToolNote}
              </p>
            )}

            <div className="space-y-2.5">
              {activeReport.findings.map((f) => (
                <div key={f.id} className="bg-[#09090B] border border-zinc-800 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-100">{f.title}</span>
                    <span
                      className={`font-mono font-medium ${
                        f.severity === 'Critical'
                          ? 'text-red-400'
                          : f.severity === 'High'
                            ? 'text-orange-400'
                            : f.severity === 'Medium'
                              ? 'text-amber-300'
                              : 'text-zinc-400'
                      }`}
                    >
                      {f.severity} · {f.remediationStatus}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-zinc-500">{f.component}</p>
                  <p className="text-xs text-zinc-300 font-mono break-words">{f.evidenceRedacted}</p>
                  <p className="text-xs text-zinc-400">Fix: {f.recommendedFix}</p>
                </div>
              ))}
            </div>

            {/* AI Security Assistant */}
            <div className="pt-4 border-t border-zinc-800 space-y-3">
              <p className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#A3FF12]" />
                AI Security Assistant
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={askSecurityAi}
                  className="h-10 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-semibold text-xs cursor-pointer whitespace-nowrap"
                >
                  {aiBusy ? 'Analyzing...' : 'Explain Findings'}
                </button>
              </div>
              {aiReply && (
                <div className="text-xs text-zinc-200 bg-[#09090B] border border-zinc-800 rounded-xl p-3.5 leading-relaxed whitespace-pre-line">
                  {aiReply}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Immutable Security Audit Log */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h3 className="text-lg font-display font-bold text-zinc-100">Immutable Audit Trail</h3>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-6 text-xs text-zinc-500">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-zinc-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Action</th>
                  <th className="py-2.5 px-4 font-medium">Summary</th>
                  <th className="py-2.5 px-4 font-medium">Actor</th>
                  <th className="py-2.5 px-4 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                {auditLogs.slice(0, 25).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 text-orange-400 whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-4 text-zinc-300">{log.summary}</td>
                    <td className="py-2.5 px-4 font-mono text-zinc-500">{log.actorEmail}</td>
                    <td className="py-2.5 px-4 text-right text-zinc-500 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
