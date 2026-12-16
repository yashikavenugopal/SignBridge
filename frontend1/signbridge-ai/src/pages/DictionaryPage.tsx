import React, { useState, useEffect, useCallback } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import { SignPosePlayer, flattenSequenceToSteps, type SignSequenceUnit } from '../components/SignPosePlayer';
import { API_BASE_URL } from '../config';
import {
  BookOpen,
  Search,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Filter,
  Info,
  X,
  RefreshCw,
  VideoOff,
  ExternalLink,
} from 'lucide-react';

interface IslSignEntry {
  sign_id: string;
  english_meaning: string;
  isl_label: string;
  category: string;
  description: string;
  reference_media_url: string | null;
  media_type: string;
  media_status: 'verified_pose' | 'verified_media' | 'missing_reference_media';
  source_name: string;
  attribution: string;
  license: string;
  dataset_contributor: string;
  verification_status: 'verified' | 'needs_media_review' | 'unverified';
  recognition_supported: boolean;
  pose_frames: number[][][] | null;
  tags: string[];
}

interface DictionaryStats {
  total_signs: number;
  verified_signs: number;
  recognition_supported_signs: number;
  signs_with_media: number;
  missing_media_signs: number;
  categories: Record<string, number>;
}

const SAMPLE_IMPORT_JSON = JSON.stringify(
  [
    {
      isl_label: 'SIGN LANGUAGE',
      english_meaning: 'Sign language / Visual communication',
      category: 'Common Expressions',
      description: 'Both open hands rotate alternately inward in circles in neutral chest space.',
      source_name: 'ISLRTC Digital ISL Dictionary',
      attribution: 'Indian Sign Language Research and Training Centre (islrtc.nic.in)',
      license: 'Official Public Educational Reference',
      verification_status: 'verified',
      tags: ['isl', 'communication'],
    },
  ],
  null,
  2
);

export const DictionaryPage: React.FC = () => {
  const [signs, setSigns] = useState<IslSignEntry[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [stats, setStats] = useState<DictionaryStats | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recognitionOnly, setRecognitionOnly] = useState<boolean>(false);
  const [mediaFilter, setMediaFilter] = useState<string>('all');
  const [selectedSign, setSelectedSign] = useState<IslSignEntry | null>(null);
  const [poseStepIndex, setPoseStepIndex] = useState(0);
  const [isPosePlaying, setIsPosePlaying] = useState(false);
  const [poseSpeed, setPoseSpeed] = useState(1);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPayload, setImportPayload] = useState(SAMPLE_IMPORT_JSON);
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const fetchDictionary = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'All') params.set('category', selectedCategory);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (recognitionOnly) params.set('recognition_only', 'true');
      if (mediaFilter !== 'all') params.set('media_status', mediaFilter);

      const res = await fetch(`${API_BASE_URL}/isl-dictionary?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      setSigns(data.signs || []);
      setCategories(data.categories || []);
      setStats(data.stats || null);
      if (data.signs?.length > 0 && !selectedSign) {
        setSelectedSign(data.signs[0]);
      } else if (selectedSign) {
        const refreshed = (data.signs || []).find((s: IslSignEntry) => s.sign_id === selectedSign.sign_id);
        if (refreshed) setSelectedSign(refreshed);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not load ISL dictionary (${err.message}). Verify the Flask backend is running.`
          : 'Could not reach ISL dictionary backend.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchQuery, recognitionOnly, mediaFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchDictionary();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchDictionary]);

  const handleImportSubmit = async () => {
    setImporting(true);
    setImportFeedback(null);
    try {
      const trimmed = importPayload.trim();
      let body: Record<string, unknown>;
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed);
        body = {
          signs: Array.isArray(parsed) ? parsed : parsed.signs,
          skip_duplicates: true,
        };
      } else {
        body = { csv: trimmed, skip_duplicates: true };
      }

      const res = await fetch(`${API_BASE_URL}/isl-dictionary/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Import failed (${res.status})`);

      setImportFeedback(
        `Imported: ${data.inserted} added, ${data.skipped} duplicates skipped` +
          (data.errors?.length ? ` · Warnings: ${data.errors.slice(0, 2).join('; ')}` : '')
      );
      await fetchDictionary();
    } catch (err) {
      setImportFeedback(err instanceof Error ? err.message : 'Invalid JSON or CSV payload.');
    } finally {
      setImporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportPayload(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <AppLayout
      title="ISL Sign Dictionary"
      description="Curated Indian Sign Language vocabulary with attribution, category filtering, and honest reference-media tracking."
    >
      <div className="space-y-6">
        {/* Top Summary & Controls Strip */}
        <div className="atelier-panel p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <BookOpen className="w-4 h-4 text-[#BC6C4C]" />
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#7C6255]">
                  Lexicon vs. Recognition Boundary
                </span>
              </div>
              <p className="text-sm text-[#573D32] max-w-2xl leading-relaxed">
                This dictionary catalogs authentic ISL vocabulary with source attribution (ISLRTC &amp; AI4Bharat INCLUDE). Entries marked{' '}
                <span className="font-semibold text-[#344E41]">Recognition Ready</span> are actively trained in the live recognition model; dictionary-only terms stay clearly separated without fabricated animations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {stats && (
                <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-[#EADBC8]/55 border border-[#D4A373]/30 text-xs">
                  <span>
                    <strong className="text-[#573D32]">{stats.total_signs}</strong>{' '}
                    <span className="text-[#7C6255]">ISL terms</span>
                  </span>
                  <span className="text-[#D4A373]">•</span>
                  <span>
                    <strong className="text-[#344E41]">{stats.recognition_supported_signs}</strong>{' '}
                    <span className="text-[#7C6255]">model-recognized</span>
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setImportFeedback(null);
                  setShowImportModal(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#BC6C4C] hover:bg-[#A05235] text-[#FAF3E8] text-xs font-semibold transition-all shadow-sm cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Vocabulary</span>
              </button>
            </div>
          </div>

          {/* Search & Attribute Filters */}
          <div className="mt-5 pt-4 border-t border-[#573D32]/10 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-[#7C6255] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <label htmlFor="isl-dict-search" className="sr-only">
                Search ISL signs by gloss, English meaning, or description
              </label>
              <input
                id="isl-dict-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ISL signs (e.g., NAMASTE, hospital, direction, eat)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#FAF3E8] border border-[#D4A373]/40 text-sm text-[#573D32] placeholder-[#7C6255] focus:outline-none focus:border-[#BC6C4C]"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="isl-media-filter" className="sr-only">
                Filter by media availability
              </label>
              <select
                id="isl-media-filter"
                value={mediaFilter}
                onChange={(e) => setMediaFilter(e.target.value)}
                className="w-full px-4 py-2.5 rounded-full bg-[#FAF3E8] border border-[#D4A373]/40 text-xs font-medium text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
              >
                <option value="all">All Reference Media States</option>
                <option value="verified_pose">Verified 3D Poses Available</option>
                <option value="missing_reference_media">Dictionary Only (Media Unbundled)</option>
              </select>
            </div>

            <div className="md:col-span-3 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setRecognitionOnly((v) => !v)}
                aria-pressed={recognitionOnly}
                className={`w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  recognitionOnly
                    ? 'bg-[#344E41] text-[#FAF3E8] border-[#344E41]'
                    : 'bg-[#FAF3E8] text-[#573D32] border-[#D4A373]/40 hover:bg-[#EADBC8]/60'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>{recognitionOnly ? 'Recognition Supported Only' : 'Filter: Model Supported'}</span>
              </button>
            </div>
          </div>

          {/* 14 Category Chips */}
          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="ISL Categories">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                selectedCategory === 'All'
                  ? 'bg-[#573D32] text-[#FAF3E8] border-[#573D32]'
                  : 'bg-[#FAF3E8] text-[#573D32] border-[#D4A373]/30 hover:bg-[#EADBC8]/60'
              }`}
            >
              All ({stats?.total_signs ?? signs.length})
            </button>
            {categories.map((cat) => {
              const count = stats?.categories?.[cat] ?? 0;
              const active = selectedCategory === cat;
              return (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#BC6C4C] text-[#FAF3E8] border-[#BC6C4C]'
                      : 'bg-[#FAF3E8] text-[#573D32] border-[#D4A373]/30 hover:bg-[#EADBC8]/60'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Directory + Inspector Split */}
        {errorMsg ? (
          <div role="alert" className="atelier-panel p-6 flex items-center justify-between gap-4 border-[#B83B33]/35 bg-[#B83B33]/10">
            <div className="flex items-center gap-3 text-[#9E2A22]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <p className="text-sm font-medium">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={fetchDictionary}
              className="px-4 py-2 rounded-full bg-[#9E2A22] text-[#FAF3E8] text-xs font-semibold shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Columns: Searchable Entries List */}
            <div className="lg:col-span-7 space-y-3">
              {loading ? (
                <div className="atelier-panel p-10 text-center text-sm text-[#7C6255]">
                  <RefreshCw className="w-5 h-5 animate-spin text-[#BC6C4C] mx-auto mb-2" />
                  Loading ISL dictionary entries...
                </div>
              ) : signs.length === 0 ? (
                <div className="atelier-panel p-10 text-center space-y-2">
                  <p className="text-base font-semibold text-[#573D32]">No matching ISL signs found</p>
                  <p className="text-xs text-[#7C6255]">
                    Try clearing your search query or switching category filters.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {signs.map((sign) => {
                    const isSelected = selectedSign?.sign_id === sign.sign_id;
                    return (
                      <button
                        type="button"
                        key={sign.sign_id}
                        onClick={() => setSelectedSign(sign)}
                        className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-[#FDF9F2] border-[#BC6C4C] shadow-[0_8px_20px_-10px_rgba(188,108,76,0.35)]'
                            : 'bg-[#FAF3E8]/90 border-[#573D32]/10 hover:border-[#BC6C4C]/45 hover:bg-[#FDF9F2]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-sm font-bold text-[#573D32] tracking-tight">
                              {sign.isl_label}
                            </span>
                            {sign.recognition_supported ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#344E41]/12 text-[#344E41] border border-[#344E41]/25 shrink-0">
                                <Sparkles className="w-2.5 h-2.5" /> Model Ready
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#EADBC8] text-[#573D32] shrink-0">
                                Lexicon
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-[#7C6255] mt-1">
                            {sign.english_meaning}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#573D32]/[0.07] text-[11px]">
                          <span className="text-[#7C6255] truncate">{sign.category}</span>
                          {sign.verification_status === 'needs_media_review' ? (
                            <span className="text-[#9E2A22] font-medium shrink-0">Needs Review</span>
                          ) : sign.media_status === 'verified_pose' ? (
                            <span className="text-[#344E41] font-medium shrink-0">3D Pose</span>
                          ) : (
                            <span className="text-[#7C6255] shrink-0">Text Entry</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right 5 Columns: Selected Sign Detail, Reference Pose & Attribution */}
            <div className="lg:col-span-5 lg:sticky lg:top-24">
              {selectedSign ? (
                <div className="atelier-panel p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                        {selectedSign.category}
                      </span>
                      <h2 className="font-display text-2xl font-semibold text-[#573D32] mt-0.5">
                        {selectedSign.isl_label}
                      </h2>
                      <p className="text-sm text-[#7C6255] mt-0.5">{selectedSign.english_meaning}</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                        selectedSign.verification_status === 'verified'
                          ? 'bg-[#344E41]/10 text-[#344E41] border-[#344E41]/25'
                          : 'bg-[#BC6C4C]/12 text-[#9E2A22] border-[#BC6C4C]/35'
                      }`}
                    >
                      {selectedSign.verification_status === 'verified' ? 'Verified ISL Term' : 'Needs Review'}
                    </span>
                  </div>

                  {/* Reference Media / Pose Visualization or Honest Missing Media Notice */}
                  {selectedSign.pose_frames && selectedSign.pose_frames.length > 0 ? (
                    <div className="space-y-2">
                      <SignPosePlayer
                        steps={flattenSequenceToSteps([
                          {
                            gloss: selectedSign.isl_label,
                            display_label: selectedSign.isl_label,
                            status: 'supported',
                            asset_type: selectedSign.pose_frames.length > 1 ? 'landmark_sequence' : 'landmark_pose',
                            frames: selectedSign.pose_frames,
                            source: selectedSign.source_name,
                            note: selectedSign.description,
                          } as SignSequenceUnit,
                        ])}
                        activeStepIndex={poseStepIndex}
                        isPlaying={isPosePlaying}
                        speed={poseSpeed}
                        onTogglePlay={() => setIsPosePlaying((p) => !p)}
                        onReplay={() => {
                          setPoseStepIndex(0);
                          setIsPosePlaying(true);
                        }}
                        onPrev={() => {
                          setIsPosePlaying(false);
                          setPoseStepIndex((i) => Math.max(0, i - 1));
                        }}
                        onNext={() => {
                          setIsPosePlaying(false);
                          setPoseStepIndex((i) =>
                            Math.min((selectedSign.pose_frames?.length || 1) - 1, i + 1)
                          );
                        }}
                        onChangeSpeed={setPoseSpeed}
                      />
                      <p className="text-[11px] text-[#344E41] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Authentic recorded 21-point hand pose rendered from project dataset.</span>
                      </p>
                    </div>
                  ) : selectedSign.reference_media_url ? (
                    <div className="p-4 rounded-2xl bg-[#EADBC8]/50 border border-[#D4A373]/30 space-y-2">
                      <p className="text-xs font-semibold text-[#573D32]">External Reference Media Linked</p>
                      <a
                        href={selectedSign.reference_media_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BC6C4C] hover:underline"
                      >
                        <span>Open Reference Resource</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-[#EADBC8]/45 border border-[#D4A373]/30 flex items-start gap-3">
                      <VideoOff className="w-5 h-5 text-[#7C6255] shrink-0 mt-0.5" />
                      <div className="text-xs text-[#573D32] leading-relaxed">
                        <p className="font-semibold">Reference video/pose not bundled locally</p>
                        <p className="text-[#7C6255] mt-1">
                          Following SignBridgeAI&apos;s strict integrity policy, no synthetic or ASL placeholder animation is fabricated for this term. Follow the written ISL guide below or attach verified ISLRTC / INCLUDE CC-BY-4.0 reference media.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Signing Description */}
                  <div className="space-y-1.5">
                    <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7C6255]">
                      ISL Articulation Guide
                    </h3>
                    <p className="text-sm text-[#573D32] leading-relaxed bg-[#FAF3E8] p-3.5 rounded-2xl border border-[#573D32]/10">
                      {selectedSign.description}
                    </p>
                  </div>

                  {/* Provenance & Recognition Separation Card */}
                  <div className="p-4 rounded-2xl bg-[#EADBC8]/35 border border-[#573D32]/10 space-y-2 text-xs">
                    <div className="flex items-start gap-2">
                      <Info className="w-4 h-4 text-[#BC6C4C] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-semibold text-[#573D32]">
                          Source: {selectedSign.source_name}
                        </p>
                        <p className="text-[#7C6255]">{selectedSign.attribution}</p>
                        <p className="text-[#7C6255]">
                          License: <span className="font-medium text-[#573D32]">{selectedSign.license}</span>
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#573D32]/10 flex items-center justify-between">
                      <span className="text-[#7C6255]">Live Camera Recognition</span>
                      <span
                        className={`font-semibold ${
                          selectedSign.recognition_supported ? 'text-[#344E41]' : 'text-[#7C6255]'
                        }`}
                      >
                        {selectedSign.recognition_supported
                          ? 'Active in Model'
                          : 'Not Yet Trained (Train via Sign Trainer)'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="atelier-panel p-8 text-center text-sm text-[#7C6255]">
                  Select any sign from the directory to inspect its ISL guide, attribution, and recognition status.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Vocabulary Import Modal */}
      {showImportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
          className="fixed inset-0 z-50 bg-[#2C1E18]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="atelier-panel w-full max-w-2xl p-6 bg-[#FAF3E8] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 id="import-modal-title" className="font-display text-xl font-semibold text-[#573D32]">
                Import Verified ISL Vocabulary
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close import modal"
                className="p-2 rounded-full hover:bg-[#EADBC8] text-[#573D32] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#7C6255] leading-relaxed">
              Paste JSON array entries or CSV rows (headers: <code className="text-[#573D32]">isl_label,english_meaning,category,description,source_name,attribution,license</code>). Duplicate labels are safely skipped and entries require source attribution.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#573D32] mb-1.5">
                Upload .json or .csv file
              </label>
              <input
                type="file"
                accept=".json,.csv"
                onChange={handleFileUpload}
                className="text-xs text-[#573D32] file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-[#EADBC8] file:text-[#573D32] file:font-semibold"
              />
            </div>

            <textarea
              value={importPayload}
              onChange={(e) => setImportPayload(e.target.value)}
              rows={9}
              className="w-full p-3.5 rounded-2xl bg-[#FDF9F2] border border-[#D4A373]/40 font-mono text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
            />

            {importFeedback && (
              <div className="p-3 rounded-xl bg-[#EADBC8]/60 border border-[#BC6C4C]/30 text-xs text-[#573D32]">
                {importFeedback}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-full text-xs font-medium bg-[#EADBC8] text-[#573D32] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleImportSubmit}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-[#BC6C4C] hover:bg-[#A05235] text-[#FAF3E8] disabled:opacity-50 cursor-pointer"
              >
                {importing ? 'Importing...' : 'Validate & Import'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
};
