import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderOpen,
  Globe,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { IS_OWNER_LOCAL_MODE, MAX_RAW_VIDEO_SECONDS } from '../lib/appMode';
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
}

const VISUAL_MIX_LABELS: Record<NonNullable<StyleDNA['referenceVisualMix']>, string> = {
  motion_heavy: 'AI Motion Heavy',
  image_heavy: 'Pixabay Photos & Vectors',
  video_heavy: 'Pixabay Video B-Roll',
  balanced_mix: 'Balanced AI + Pixabay',
};

export const UploadPanel: React.FC<UploadPanelProps> = ({
  languageId,
  onLanguageIdChange,
  customLanguageName,
  onCustomLanguageNameChange,
  captionMode,
  onCaptionModeChange,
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
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const refVideoInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const hasReferenceStyle = Boolean(selectedStyle.referenceClone?.enabled);

  const handleFiles = (files: FileList | null) => {
    if (!hasReferenceStyle || !files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  return (
    <div className="space-y-4">
      {/* Step 1: Mandatory Reference Reel Upload (Zero Templates) */}
      <div className="rounded-2xl border-2 border-[#17143A] bg-[#5546FF] p-3.5 text-white shadow-[4px_4px_0px_#17143A] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
            <Sparkles className="h-3 w-3" /> Step 01 • Reference Video
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
              hasReferenceStyle
                ? 'border-[#17143A] bg-white text-[#17143A]'
                : 'border-white/30 bg-[#17143A]/45 text-[#FFD426]'
            }`}
          >
            {hasReferenceStyle ? '✓ DNA Ready' : 'Required'}
          </span>
        </div>

        <h3 className="font-varen-display text-lg uppercase leading-none">
          UPLOAD YOUR{' '}
          <span className="font-editorial-serif italic font-bold lowercase text-[#FF7BCA]">
            reference
          </span>{' '}
          REEL FIRST
        </h3>

        <p className="text-[11px] text-white/85 leading-snug font-medium">
          AI clones exact caption colors, placement, typography mix, camera cut angles, runtime
          transitions, visual FX &amp; pacing from your reference video — zero templates.
        </p>

        <input
          ref={refVideoInputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) onUploadReferenceStyle(e.target.files[0]);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          disabled={isExtractingStyle || isAnalyzing}
          onClick={() => refVideoInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3 py-2.5 text-xs font-black text-[#17143A] shadow-[3px_3px_0px_#17143A] hover:bg-[#d2ff4d] disabled:opacity-60 transition cursor-pointer"
        >
          {isExtractingStyle ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Video className="h-3.5 w-3.5" />
          )}
          {isExtractingStyle
            ? 'Cloning Reference DNA...'
            : hasReferenceStyle
              ? 'Swap Reference Video'
              : 'Upload Reference Video'}
        </button>

        {/* Extracted Reference DNA Readout */}
        {hasReferenceStyle && (
          <div className="rounded-xl border border-[#BFFF0A]/70 bg-[#17143A] p-2.5 text-[10px] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-extrabold text-[#BFFF0A] truncate">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                <span className="truncate">{selectedStyle.presetName}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  onSelectStyle({ ...selectedStyle, referenceClone: undefined })
                }
                className="text-white/75 hover:text-white underline shrink-0 cursor-pointer font-bold"
              >
                Clear
              </button>
            </div>

            {selectedStyle.referenceSummary && (
              <p className="text-[10px] text-white/80 leading-snug">
                {selectedStyle.referenceSummary}
              </p>
            )}

            <div className="flex flex-wrap gap-1">
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-white">
                Y {Math.round(selectedStyle.captionYPct)}% • {selectedStyle.captionAnimation}
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#7FE3FF]">
                {selectedStyle.runtimeTransitionRecipe?.kind || selectedStyle.preferredTransition}
              </span>
              {selectedStyle.cameraAnglesProfile && selectedStyle.cameraAnglesProfile.length > 0 && (
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#FF7BCA]">
                  {selectedStyle.cameraAnglesProfile.slice(0, 2).join(', ')}
                </span>
              )}
              {selectedStyle.runtimeEffectRecipe?.colorGrade &&
                selectedStyle.runtimeEffectRecipe.colorGrade !== 'neutral' && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#FFD426]">
                    FX: {selectedStyle.runtimeEffectRecipe.colorGrade}
                  </span>
                )}
              {selectedStyle.referenceVisualMix && (
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#BFFF0A]">
                  {VISUAL_MIX_LABELS[selectedStyle.referenceVisualMix]}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Saved Cloned References */}
        {savedStyles.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-white/20">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-white/75">
              Saved Cloned References ({savedStyles.length})
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {savedStyles.map((item) => {
                const isActive =
                  selectedStyle.id === item.style.id && selectedStyle.referenceClone?.enabled;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1 text-[10px] ${
                      isActive ? 'bg-[#BFFF0A] text-[#17143A] font-black' : 'bg-black/25 text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectStyle({
                          ...item.style,
                          referenceClone: item.style.referenceClone || {
                            enabled: true,
                            allowedWordStyles: ['regular', 'bold', 'highlight_box', 'serif_italic'],
                          },
                        })
                      }
                      className="truncate text-left flex-1 hover:underline cursor-pointer"
                    >
                      {item.style.presetName}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedStyle(item.id)}
                      className={`${
                        isActive ? 'text-[#17143A]/70 hover:text-[#17143A]' : 'text-white/70 hover:text-[#BFFF0A]'
                      } cursor-pointer`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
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

      {/* Step 3: Upload Raw Video (Strictly Locked Until Reference DNA Exists) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (hasReferenceStyle) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (hasReferenceStyle) handleFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!hasReferenceStyle) {
            refVideoInputRef.current?.click();
            return;
          }
          if (!isAnalyzing) inputRef.current?.click();
        }}
        className={`relative rounded-2xl border-2 p-4 text-center transition-all ${
          !hasReferenceStyle
            ? 'cursor-pointer border-dashed border-[#17143A]/45 bg-[#EAE6FA] opacity-90'
            : dragging
              ? 'cursor-pointer border-dashed border-[#5546FF] bg-[#5546FF]/15'
              : 'cursor-pointer border-dashed border-[#17143A] bg-white hover:bg-[#BFFF0A]/15 shadow-[4px_4px_0px_#17143A]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div
          className={`mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#17143A] ${
            !hasReferenceStyle
              ? 'bg-[#17143A] text-[#FFD426]'
              : 'bg-[#BFFF0A] text-[#17143A]'
          }`}
        >
          {!hasReferenceStyle ? (
            <Lock className="h-4 w-4" />
          ) : isAnalyzing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>
        <p className="font-varen-display text-lg uppercase text-[#17143A]">
          {!hasReferenceStyle
            ? 'STEP 01 REFERENCE REQUIRED'
            : isAnalyzing
              ? 'CLONING & EDITING...'
              : 'UPLOAD RAW FOOTAGE'}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-[#17143A]/75">
          {!hasReferenceStyle
            ? 'Click here to upload a Reference Reel first so AI knows your exact style.'
            : isAnalyzing
              ? 'Applying reference cuts, Pixabay photos/vectors/video & open-source audio...'
              : 'Raw pauses & stutters trimmed first, then edited to match your Reference Reel.'}
        </p>

        {!IS_OWNER_LOCAL_MODE && hasReferenceStyle && (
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
    </div>
  );
};
