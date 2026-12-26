import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  FolderOpen,
  Globe,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wand2,
} from 'lucide-react';
import { IS_OWNER_LOCAL_MODE, MAX_RAW_VIDEO_SECONDS } from '../lib/appMode';
import { WORLDWIDE_EDITING_PRESETS } from '../types/editingStyles';
import { MAJOR_LANGUAGE_PRESETS } from '../types/languages';
import { CaptionMode, StyleDNA } from '../types/timeline';

export interface SavedStyleItem {
  id: string;
  createdAt: string;
  style: StyleDNA;
}

export interface SavedProjectItem {
  id: string;
  updatedAt: string;
  title: string;
  durationSec: number;
  languageId: string;
  presetName: string;
}

interface UploadPanelProps {
  languageId: string;
  onLanguageIdChange: (id: string) => void;
  customLanguageName: string;
  onCustomLanguageNameChange: (val: string) => void;
  captionMode: CaptionMode;
  onCaptionModeChange: (mode: CaptionMode) => void;
  editingStyleId: string;
  onEditingStyleIdChange: (id: string) => void;
  selectedStyle: StyleDNA;
  onSelectStyle: (style: StyleDNA) => void;
  savedStyles: SavedStyleItem[];
  onDeleteSavedStyle: (id: string) => void;
  savedProjects: SavedProjectItem[];
  onLoadSavedProject: (id: string) => void;
  onDeleteSavedProject: (id: string) => void;
  removeSilences: boolean;
  onRemoveSilencesChange: (val: boolean) => void;
  isAnalyzing: boolean;
  isExtractingStyle: boolean;
  onUploadFile: (file: File) => void;
  onUploadReferenceStyle: (file: File) => void;
  onLoadDemo: () => void;
  hasProject: boolean;
}

export const UploadPanel: React.FC<UploadPanelProps> = ({
  languageId,
  onLanguageIdChange,
  customLanguageName,
  onCustomLanguageNameChange,
  captionMode,
  onCaptionModeChange,
  editingStyleId,
  onEditingStyleIdChange,
  selectedStyle,
  onSelectStyle,
  savedStyles,
  onDeleteSavedStyle,
  savedProjects,
  onLoadSavedProject,
  onDeleteSavedProject,
  removeSilences,
  onRemoveSilencesChange,
  isAnalyzing,
  isExtractingStyle,
  onUploadFile,
  onUploadReferenceStyle,
  onLoadDemo,
  hasProject,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const refVideoInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const sampleCards = WORLDWIDE_EDITING_PRESETS.filter((p) => Boolean(p.sampleVideoUrl));
  const activeWorldPreset =
    WORLDWIDE_EDITING_PRESETS.find((p) => p.id === editingStyleId) ||
    WORLDWIDE_EDITING_PRESETS[0];

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  return (
    <div className="space-y-4">
      {/* Step 1: Visual Sample Style Videos + Reference Reel Upload (No Dropdown) */}
      <div className="rounded-2xl border-2 border-[#17143A] bg-[#5546FF] p-3.5 text-white shadow-[4px_4px_0px_#17143A] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
            <Wand2 className="h-3 w-3" /> Step 01 • Style Sample
          </span>
          <button
            type="button"
            onClick={() => {
              onEditingStyleIdChange('auto_ai_best');
              const autoPreset = WORLDWIDE_EDITING_PRESETS[0];
              if (autoPreset) {
                onSelectStyle({ ...selectedStyle, ...autoPreset.stylePatch, id: autoPreset.id });
              }
            }}
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black transition cursor-pointer ${
              editingStyleId === 'auto_ai_best'
                ? 'border-[#17143A] bg-white text-[#17143A]'
                : 'border-white/30 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {editingStyleId === 'auto_ai_best' ? '✓ Smart Auto' : 'Smart Auto'}
          </button>
        </div>

        <h3 className="font-varen-display text-lg uppercase leading-none">
          PICK A{' '}
          <span className="font-editorial-serif italic font-bold lowercase text-[#FF7BCA]">
            sample
          </span>{' '}
          REEL STYLE
        </h3>

        {/* Interactive Sample Video Cards (based on your real sample reels) */}
        <div className="grid grid-cols-2 gap-2">
          {sampleCards.map((sample) => {
            const isSelected = editingStyleId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  onEditingStyleIdChange(sample.id);
                  onSelectStyle({
                    ...selectedStyle,
                    ...sample.stylePatch,
                    id: sample.id,
                    referenceClone: undefined,
                  });
                }}
                className={`group relative overflow-hidden rounded-xl border-2 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-[#BFFF0A] ring-2 ring-[#BFFF0A] bg-[#17143A]'
                    : 'border-white/25 bg-[#17143A]/75 hover:border-white/60'
                }`}
              >
                <div className="relative aspect-[9/11] w-full overflow-hidden bg-black">
                  <video
                    src={sample.sampleVideoUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
                  <span
                    className="absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[8px] font-black uppercase text-[#17143A]"
                    style={{ backgroundColor: sample.accentColor }}
                  >
                    {sample.badge}
                  </span>
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 rounded-full bg-[#BFFF0A] px-1.5 py-0.5 text-[8px] font-black text-[#17143A]">
                      ACTIVE
                    </span>
                  )}
                  <div className="absolute bottom-1.5 left-2 right-2 text-[10px] font-extrabold text-white leading-tight truncate">
                    {sample.name.replace(/^Sample \d+ • /, '')}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <p className="rounded-xl border border-white/20 bg-[#17143A]/45 px-2.5 py-2 text-[10px] text-white/90 leading-snug">
          <strong className="text-[#BFFF0A]">{activeWorldPreset.name}:</strong>{' '}
          {activeWorldPreset.summary}
        </p>

        {/* Reference Video Style Uploader (Works on Mobile + Desktop SaaS & Local) */}
        <div className="pt-1 border-t border-white/20 space-y-2">
          <input
            ref={refVideoInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) onUploadReferenceStyle(e.target.files[0]);
            }}
          />
          <button
            type="button"
            disabled={isExtractingStyle}
            onClick={() => refVideoInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-1.5 rounded-full border border-[#BFFF0A]/50 bg-[#17143A] px-3 py-2 text-[11px] font-extrabold text-white hover:bg-[#BFFF0A] hover:text-[#17143A] transition cursor-pointer"
          >
            {isExtractingStyle ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#BFFF0A]" />
            ) : (
              <Video className="h-3.5 w-3.5 text-[#BFFF0A]" />
            )}
            {isExtractingStyle ? 'Analyzing Your Reference Reel...' : 'Or Upload Any Reference Video'}
          </button>

          {selectedStyle.referenceClone?.enabled && (
            <div className="rounded-xl border border-[#BFFF0A] bg-[#17143A] px-2.5 py-1.5 text-[10px] text-[#BFFF0A] font-bold flex items-center justify-between gap-2">
              <span className="truncate">Cloned: {selectedStyle.presetName}</span>
              <button
                type="button"
                onClick={() =>
                  onSelectStyle({ ...selectedStyle, referenceClone: undefined })
                }
                className="text-white/75 hover:text-white underline shrink-0 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {savedStyles.length > 0 && (
            <div className="space-y-1 max-h-20 overflow-y-auto">
              {savedStyles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-1 rounded bg-black/25 px-2 py-1 text-[10px]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectStyle({ ...item.style })}
                    className="truncate text-left flex-1 hover:underline cursor-pointer"
                  >
                    {item.style.presetName}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedStyle(item.id)}
                    className="text-white/70 hover:text-[#BFFF0A] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Step 2: Language Picker */}
      <div className="rounded-2xl border-2 border-[#17143A] bg-white p-3.5 space-y-2.5 shadow-[3px_3px_0px_#17143A]">
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#17143A]">
            <Globe className="h-3.5 w-3.5 text-[#5546FF]" />
            Step 02 • Caption Language
          </label>
        </div>

        <select
          value={languageId}
          onChange={(e) => onLanguageIdChange(e.target.value)}
          className="w-full rounded-xl border-2 border-[#17143A]/20 bg-[#F4F2FF] px-2.5 py-2 text-xs font-bold text-[#17143A] focus:border-[#5546FF] focus:outline-none"
        >
          {MAJOR_LANGUAGE_PRESETS.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.label}
            </option>
          ))}
          <option value="custom">Custom (Any World Language...)</option>
        </select>

        {languageId === 'custom' && (
          <input
            type="text"
            value={customLanguageName}
            onChange={(e) => onCustomLanguageNameChange(e.target.value)}
            placeholder="e.g., Deutschlish, Russlish, Sinhaglish..."
            className="w-full rounded-xl border-2 border-[#17143A]/20 bg-[#F4F2FF] px-2.5 py-1.5 text-xs text-[#17143A] focus:border-[#5546FF] focus:outline-none"
          />
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onCaptionModeChange('spoken_romanized')}
            className={`rounded-full border border-[#17143A] px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
              captionMode === 'spoken_romanized'
                ? 'bg-[#17143A] text-[#BFFF0A]'
                : 'bg-[#F4F2FF] text-[#17143A]'
            }`}
          >
            Spoken Romanize
          </button>
          <button
            type="button"
            onClick={() => onCaptionModeChange('adapt_to_language')}
            className={`rounded-full border border-[#17143A] px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
              captionMode === 'adapt_to_language'
                ? 'bg-[#5546FF] text-white'
                : 'bg-[#F4F2FF] text-[#17143A]'
            }`}
          >
            Translate &amp; Adapt
          </button>
        </div>
      </div>

      {/* Step 3: Upload Raw Video (Strict <= 60s Limit in SaaS Mode) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !isAnalyzing && inputRef.current?.click()}
        className={`relative cursor-pointer rounded-2xl border-2 border-dashed p-4 text-center transition-all ${
          dragging
            ? 'border-[#5546FF] bg-[#5546FF]/15'
            : 'border-[#17143A] bg-white hover:bg-[#BFFF0A]/15 shadow-[4px_4px_0px_#17143A]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#17143A] bg-[#BFFF0A] text-[#17143A]">
          {isAnalyzing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>
        <p className="font-varen-display text-lg uppercase text-[#17143A]">
          {isAnalyzing ? 'POLISHING & EDITING...' : 'UPLOAD RAW FOOTAGE'}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-[#17143A]/75">
          {isAnalyzing
            ? 'Cutting silences/stutters, picking visuals & audio...'
            : 'Raw stutters, repeated words & pauses are removed automatically!'}
        </p>

        {!IS_OWNER_LOCAL_MODE && (
          <div className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#C9C4FF] px-2.5 py-0.5 text-[10px] font-black text-[#17143A]">
            <Clock className="h-3 w-3" /> Max {MAX_RAW_VIDEO_SECONDS}s Clip • Free Preview
          </div>
        )}

        <label
          onClick={(e) => e.stopPropagation()}
          className="mt-3 flex items-center justify-center gap-2 cursor-pointer text-[11px] font-bold text-[#17143A]"
        >
          <input
            type="checkbox"
            checked={removeSilences}
            onChange={(e) => onRemoveSilencesChange(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#5546FF] rounded"
          />
          Auto-cut silences, stutters &amp; retakes
        </label>
      </div>

      {/* Recent Local Projects */}
      {savedProjects.length > 0 && (
        <div className="rounded-2xl border-2 border-[#17143A] bg-white p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#17143A]">
            <FolderOpen className="h-3.5 w-3.5 text-[#5546FF]" />
            Saved Device Reels ({savedProjects.length})
          </div>
          <div className="space-y-1.5 max-h-32 overflow-y-auto">
            {savedProjects.map((proj) => (
              <div
                key={proj.id}
                className="flex items-center justify-between gap-1 rounded-xl border border-[#17143A]/20 bg-[#F4F2FF] px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onLoadSavedProject(proj.id)}
                  className="text-left flex-1 truncate cursor-pointer"
                >
                  <div className="text-[11px] font-extrabold text-[#17143A] hover:text-[#5546FF] truncate">
                    {proj.title}
                  </div>
                  <div className="text-[9px] font-semibold text-[#17143A]/65 truncate">
                    {proj.languageId} • {proj.durationSec.toFixed(1)}s • {proj.presetName}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSavedProject(proj.id)}
                  className="text-[#17143A]/50 hover:text-[#FF5A3C] p-0.5 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!hasProject && (
        <button
          type="button"
          onClick={onLoadDemo}
          disabled={isAnalyzing}
          className="w-full flex items-center justify-center gap-2 rounded-full border-2 border-[#17143A] bg-white px-3 py-2 text-xs font-extrabold text-[#17143A] hover:bg-[#BFFF0A] transition cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Preview Interactive Demo
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};
