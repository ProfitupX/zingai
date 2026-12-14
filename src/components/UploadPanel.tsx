import React, { useRef, useState } from 'react';
import { Film, Loader2, Sparkles, Upload } from 'lucide-react';
import { CaptionMode } from '../types/timeline';

interface UploadPanelProps {
  captionMode: CaptionMode;
  onCaptionModeChange: (mode: CaptionMode) => void;
  removeSilences: boolean;
  onRemoveSilencesChange: (val: boolean) => void;
  isAnalyzing: boolean;
  onUploadFile: (file: File) => void;
  onLoadDemo: () => void;
  hasProject: boolean;
}

export const UploadPanel: React.FC<UploadPanelProps> = ({
  captionMode,
  onCaptionModeChange,
  removeSilences,
  onRemoveSilencesChange,
  isAnalyzing,
  onUploadFile,
  onLoadDemo,
  hasProject,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  return (
    <div className="space-y-4">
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
        className={`relative cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-all ${
          dragging
            ? 'border-[#E11D25] bg-[#E11D25]/10'
            : 'border-zinc-700/80 bg-zinc-900/60 hover:border-[#E11D25]/70 hover:bg-zinc-900'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#E11D25]/15 text-[#E11D25]">
          {isAnalyzing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>
        <p className="text-sm font-semibold text-white">
          {isAnalyzing ? 'AI Editing & Tanglish Gen...' : 'Upload Raw Video (9:16)'}
        </p>
        <p className="mt-1 text-xs text-zinc-400">
          {isAnalyzing
            ? 'Extracting speech, generating Tanglish captions & white cards...'
            : 'Drag & drop MP4/MOV or click to browse'}
        </p>
      </div>

      {/* Caption Mode */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
            AI Tanglish Mode
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => onCaptionModeChange('tanglish_spoken')}
              className={`rounded-lg px-3 py-2 text-left text-xs transition ${
                captionMode === 'tanglish_spoken'
                  ? 'bg-[#E11D25] text-white font-semibold'
                  : 'bg-zinc-800/70 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <div>Spoken Tanglish / Tamil</div>
              <div className="text-[10px] opacity-80 font-normal">
                Tamil/Tanglish speech → clean Tanglish captions
              </div>
            </button>
            <button
              type="button"
              onClick={() => onCaptionModeChange('english_to_tanglish')}
              className={`rounded-lg px-3 py-2 text-left text-xs transition ${
                captionMode === 'english_to_tanglish'
                  ? 'bg-[#E11D25] text-white font-semibold'
                  : 'bg-zinc-800/70 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <div>English → Tanglish Hook</div>
              <div className="text-[10px] opacity-80 font-normal">
                English speech → catchy creator Tanglish
              </div>
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between cursor-pointer pt-1">
          <span className="text-xs text-zinc-300">Auto-trim leading silence</span>
          <input
            type="checkbox"
            checked={removeSilences}
            onChange={(e) => onRemoveSilencesChange(e.target.checked)}
            className="h-4 w-4 accent-[#E11D25] rounded"
          />
        </label>
      </div>

      {!hasProject && (
        <button
          type="button"
          onClick={onLoadDemo}
          disabled={isAnalyzing}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800 transition"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#E11D25]" />
          Preview Editorial Style Demo
        </button>
      )}
    </div>
  );
};
