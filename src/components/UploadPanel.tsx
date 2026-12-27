import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FolderOpen,
  Globe,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { IS_OWNER_LOCAL_MODE, MAX_RAW_VIDEO_SECONDS } from '../lib/appMode';
import { MAJOR_LANGUAGE_PRESETS } from '../types/languages';
import { SIX_STUDIO_STYLES } from '../types/studioStyles';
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
  const [showRefDrawer, setShowRefDrawer] = useState(
    Boolean(selectedStyle.referenceClone?.enabled)
  );

  const hasReferenceStyle = Boolean(selectedStyle.referenceClone?.enabled);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  return (
    <div className="space-y-4">
      {/* Step 1: 6 Signature Creator Styles (Default, Ready Immediately) */}
      <div className="rounded-2xl border-2 border-[#17143A] bg-white p-3.5 text-[#17143A] shadow-[4px_4px_0px_#17143A] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
            <Sparkles className="h-3 w-3" /> Step 01 • Pick Edit Style
          </span>
          <span className="rounded-full bg-[#17143A] px-2 py-0.5 text-[9px] font-black text-white">
            6 Signature Looks
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {SIX_STUDIO_STYLES.map((preset) => {
            const isSelected = !hasReferenceStyle && selectedStyle.id === preset.id;
            const isPaperGrid = preset.cardBgHex.toUpperCase() === '#F3F2EE';
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onSelectStyle({
                    ...selectedStyle,
                    ...preset.stylePatch,
                    id: preset.id,
                    presetName: preset.name,
                    referenceClone: undefined,
                  })
                }
                className={`rounded-xl border-2 p-2 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-[#17143A] bg-[#F4F2FF] shadow-[2px_2px_0px_#17143A]'
                    : 'border-[#E5DDD3] bg-[#FAF6F0] hover:border-[#17143A]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div
                    className="h-4 flex-1 rounded px-1.5 flex items-center text-[7px] font-black uppercase truncate border border-black/15"
                    style={{
                      backgroundColor: preset.cardBgHex,
                      color: preset.inkHex,
                      backgroundImage: isPaperGrid
                        ? 'linear-gradient(rgba(23,20,58,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(23,20,58,0.08) 1px, transparent 1px)'
                        : undefined,
                      backgroundSize: isPaperGrid ? '8px 8px' : undefined,
                    }}
                  >
                    <span
                      className="inline-block h-2 w-2 rounded-full mr-1 shrink-0"
                      style={{ backgroundColor: preset.accentHex }}
                    />
                    <span className="truncate">{preset.badge}</span>
                  </div>
                  {isSelected && (
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#17143A] text-[#BFFF0A]">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-black text-[#17143A] truncate">
                  {preset.shortLabel}
                </div>
              </button>
            );
          })}
        </div>

        {/* Optional Reference Video Cloning Drawer */}
        <div className="pt-1 border-t border-[#E5DDD3]">
          <button
            type="button"
            onClick={() => setShowRefDrawer((v) => !v)}
            className="w-full flex items-center justify-between rounded-xl bg-[#5546FF]/10 hover:bg-[#5546FF]/15 px-2.5 py-1.5 text-[10px] font-black text-[#5546FF] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Video className="h-3 w-3" />
              {hasReferenceStyle
                ? `Reference Active: ${selectedStyle.presetName}`
                : 'Optional: Clone Reference Reel'}
            </span>
            {showRefDrawer ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {(showRefDrawer || hasReferenceStyle) && (
            <div className="mt-2 rounded-xl border border-[#17143A]/20 bg-[#5546FF] p-2.5 text-white space-y-2">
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
                className="w-full flex items-center justify-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3 py-1.5 text-[11px] font-black text-[#17143A] hover:bg-[#d2ff4d] disabled:opacity-60 transition cursor-pointer"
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
                    : 'Upload Reference Video (Optional)'}
              </button>

              {hasReferenceStyle && (
                <div className="rounded-lg border border-[#BFFF0A]/70 bg-[#17143A] p-2 text-[10px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#BFFF0A] truncate">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{selectedStyle.presetName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const look1 = SIX_STUDIO_STYLES[0];
                        onSelectStyle({
                          ...selectedStyle,
                          ...look1.stylePatch,
                          id: look1.id,
                          presetName: look1.name,
                          referenceClone: undefined,
                        });
                      }}
                      className="text-white/75 hover:text-white underline shrink-0 cursor-pointer font-bold"
                    >
                      Use Looks
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      Y {Math.round(selectedStyle.captionYPct)}% • {selectedStyle.captionAnimation}
                    </span>
                    {selectedStyle.referenceVisualMix && (
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-[#BFFF0A]">
                        {VISUAL_MIX_LABELS[selectedStyle.referenceVisualMix]}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {savedStyles.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-white/20">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-white/75">
                    Saved References ({savedStyles.length})
                  </div>
                  <div className="space-y-1 max-h-20 overflow-y-auto">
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
                                  allowedWordStyles: [
                                    'regular',
                                    'bold',
                                    'highlight_box',
                                    'serif_italic',
                                  ],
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
                              isActive
                                ? 'text-[#17143A]/70 hover:text-[#17143A]'
                                : 'text-white/70 hover:text-[#BFFF0A]'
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

      {/* Step 3: Upload Raw Video (Always Ready) */}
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
        onClick={() => {
          if (!isAnalyzing) inputRef.current?.click();
        }}
        className={`relative rounded-2xl border-2 p-4 text-center transition-all cursor-pointer border-dashed border-[#17143A] ${
          dragging
            ? 'bg-[#5546FF]/15'
            : 'bg-white hover:bg-[#BFFF0A]/15 shadow-[4px_4px_0px_#17143A]'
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
        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#17143A] bg-[#BFFF0A] text-[#17143A]">
          {isAnalyzing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>
        <p className="font-varen-display text-lg uppercase text-[#17143A]">
          {isAnalyzing ? 'AI AUTO-EDITING...' : 'STEP 03 • UPLOAD RAW VIDEO'}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-[#17143A]/75">
          {isAnalyzing
            ? 'Watch live auto-editing assemble cuts, motion cards, SFX & captions...'
            : `Applies "${hasReferenceStyle ? selectedStyle.presetName : selectedStyle.presetName}" with smart cuts & Pixabay motion.`}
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
    </div>
  );
};
