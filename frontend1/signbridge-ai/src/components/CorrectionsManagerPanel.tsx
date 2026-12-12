import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Sparkles,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  History,
} from 'lucide-react';
import { API_BASE_URL } from '../config';

interface CorrectionItem {
  id: number;
  predicted_label: string | null;
  predicted_confidence: number;
  corrected_label: string;
  is_correct: boolean;
  modality: string;
  status: 'pending' | 'approved' | 'rejected' | 'confirmed';
  review_note: string | null;
  created_at: string;
}

interface ModelVersionItem {
  id: number;
  model_type: string;
  version_tag: string;
  classes: string[];
  metrics: any;
  sample_counts: Record<string, number>;
  is_active: boolean;
  notes: string;
  created_at: string;
}

export const CorrectionsManagerPanel: React.FC<{ onModelUpdated?: () => void }> = ({
  onModelUpdated,
}) => {
  const [filter, setFilter] = useState<string>('pending');
  const [corrections, setCorrections] = useState<CorrectionItem[]>([]);
  const [counts, setCounts] = useState<any>(null);
  const [versions, setVersions] = useState<ModelVersionItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isRetraining, setIsRetraining] = useState(false);

  const loadData = useCallback(() => {
    const q = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`;
    fetch(`${API_BASE_URL}/corrections${q}`)
      .then((r) => r.json())
      .then((d) => {
        setCorrections(d.corrections || []);
        setCounts(d.counts || null);
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/models/versions`)
      .then((r) => r.json())
      .then((d) => setVersions(d.versions || []))
      .catch(() => {});
  }, [filter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReview = async (id: number, decision: 'approved' | 'rejected') => {
    setStatusMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/corrections/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Review failed');
      setStatusMsg({
        type: 'ok',
        text: `Correction #${id} (${data.corrected_label}) marked as ${decision}.`,
      });
      loadData();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const handleControlledRetrain = async () => {
    setIsRetraining(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/corrections/retrain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.reason || data.error || 'Controlled retraining rejected');
      }
      setStatusMsg({
        type: 'ok',
        text: `Promoted ${data.version.version_tag} (Validation Accuracy: ${Math.round(
          (data.metrics?.heldout_val_accuracy || 0) * 100
        )}%). Previous checkpoint preserved.`,
      });
      loadData();
      onModelUpdated?.();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    } finally {
      setIsRetraining(false);
    }
  };

  const handleRollback = async (versionId: number, tag: string) => {
    setStatusMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/models/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version_id: versionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Rollback failed');
      setStatusMsg({
        type: 'ok',
        text: `Rolled back active model to checkpoint ${tag}.`,
      });
      loadData();
      onModelUpdated?.();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Counts & Controlled Retrain Action */}
      <div className="atelier-panel p-6 rounded-3xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3.5 py-2 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/12 text-xs">
            <span className="text-[#7C6255]">Pending Review:</span>{' '}
            <strong className="text-[#BC6C4C]">{counts?.by_status?.pending ?? 0}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/12 text-xs">
            <span className="text-[#7C6255]">Approved Samples:</span>{' '}
            <strong className="text-[#344E41]">{counts?.by_status?.approved ?? 0}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/12 text-xs">
            <span className="text-[#7C6255]">Confirmed Predictions:</span>{' '}
            <strong className="text-[#573D32]">{counts?.by_status?.confirmed ?? 0}</strong>
          </div>
        </div>

        <button
          type="button"
          onClick={handleControlledRetrain}
          disabled={isRetraining || (counts?.by_status?.approved ?? 0) === 0}
          className="px-6 py-3 rounded-full bg-[#344E41] hover:bg-[#273B31] disabled:opacity-45 text-[#FAF3E8] font-medium text-xs flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          <span>{isRetraining ? 'Validating & Retraining...' : 'Controlled Retrain (Approved Only)'}</span>
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
            statusMsg.type === 'ok'
              ? 'bg-[#344E41]/10 border-[#344E41]/30 text-[#344E41]'
              : 'bg-[#B83B33]/10 border-[#B83B33]/30 text-[#9E2A22]'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <ShieldCheck className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Corrections Queue */}
        <div className="lg:col-span-7 atelier-panel p-6 rounded-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#573D32]/10">
            <h3 className="font-display text-base font-semibold text-[#573D32]">
              Gesture Correction Review Queue
            </h3>
            <div className="flex items-center gap-1.5">
              {['pending', 'approved', 'confirmed', 'rejected', 'all'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilter(st)}
                  className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase cursor-pointer transition-colors ${
                    filter === st
                      ? 'bg-[#573D32] text-[#FAF3E8]'
                      : 'bg-[#FAF3E8] text-[#7C6255] border border-[#573D32]/12'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {corrections.length === 0 && (
              <p className="text-xs text-[#7C6255] py-8 text-center">
                No {filter === 'all' ? '' : filter} gesture correction records yet. Submit feedback from Live Translator.
              </p>
            )}

            {corrections.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/12 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="text-[#7C6255]">#{c.id}</span>
                    <span className="text-[#573D32] font-semibold">
                      {c.predicted_label || 'Unknown'} ({Math.round(c.predicted_confidence * 100)}%)
                    </span>
                    <span className="text-[#BC6C4C]">→</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EADBC8] text-[#573D32] font-semibold">
                      {c.corrected_label}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[#7C6255]">
                    Status: <strong className="uppercase">{c.status}</strong> • {new Date(c.created_at).toLocaleString()}
                  </div>
                </div>

                {c.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReview(c.id, 'approved')}
                      className="px-3 py-1.5 rounded-full bg-[#344E41]/12 hover:bg-[#344E41] text-[#344E41] hover:text-[#FAF3E8] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(c.id, 'rejected')}
                      className="px-3 py-1.5 rounded-full bg-[#B83B33]/10 hover:bg-[#B83B33] text-[#9E2A22] hover:text-[#FAF3E8] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Model Versions & Rollback */}
        <div className="lg:col-span-5 atelier-panel p-6 rounded-3xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#573D32]/10">
            <h3 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2">
              <History className="w-4 h-4 text-[#BC6C4C]" />
              <span>Model Versions &amp; Rollback</span>
            </h3>
            <span className="font-mono text-[10px] text-[#7C6255]">{versions.length} checkpoints</span>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {versions.map((v) => (
              <div
                key={v.id}
                className={`p-4 rounded-2xl border space-y-2 ${
                  v.is_active
                    ? 'bg-[#FAF3E8] border-[#344E41]/45'
                    : 'bg-[#FAF3E8]/70 border-[#573D32]/12'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#573D32]">
                      {v.version_tag}
                    </span>
                    {v.is_active && (
                      <span className="font-mono text-[9.5px] uppercase px-2 py-0.5 rounded-full bg-[#344E41]/12 text-[#344E41]">
                        Active
                      </span>
                    )}
                  </div>
                  {!v.is_active && (
                    <button
                      type="button"
                      onClick={() => handleRollback(v.id, v.version_tag)}
                      className="px-3 py-1 rounded-full bg-[#EADBC8] hover:bg-[#BC6C4C] text-[#573D32] hover:text-[#FAF3E8] font-mono text-[10px] uppercase flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" /> Rollback
                    </button>
                  )}
                </div>
                <div className="font-mono text-[10px] text-[#7C6255]">
                  Classes: {v.classes.length}
                  {v.metrics?.heldout_val_accuracy != null &&
                    ` • Val Acc: ${Math.round(v.metrics.heldout_val_accuracy * 100)}%`}
                </div>
                {v.notes && <p className="text-[11px] text-[#7C6255]">{v.notes}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
