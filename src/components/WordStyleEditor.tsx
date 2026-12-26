import React, { useState } from 'react';
import { CornerDownLeft, Plus, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { CaptionWord, TimelineSegment, WordStyle } from '../types/timeline';

interface WordStyleEditorProps {
  segment: TimelineSegment;
  onChange: (updated: TimelineSegment) => void;
}

const STYLE_OPTIONS: Array<{ value: WordStyle; label: string; badge: string }> = [
  { value: 'regular', label: 'Regular', badge: 'bg-[#F3ECE4] text-[#121114]' },
  { value: 'bold', label: 'Bold', badge: 'bg-[#121114] text-white font-bold' },
  { value: 'highlight_box', label: 'Accent Pill', badge: 'bg-[#6B2CF5] text-white font-bold' },
  { value: 'lime_sticker', label: 'Lime Sticker', badge: 'bg-[#D4F458] text-[#121114] font-extrabold' },
  { value: 'pink_glow', label: 'Pink Glow', badge: 'bg-[#121114] text-[#FA4CA5] font-bold' },
  { value: 'serif_italic', label: 'Serif Italic', badge: 'bg-[#EDE6DC] text-[#6B2CF5] italic font-serif' },
  { value: 'script', label: 'Script', badge: 'bg-[#FAF6F0] text-[#121114] italic border border-[#D5C9BC]' },
  { value: 'underline', label: 'Brush Line', badge: 'bg-white text-[#121114] border-b-2 border-[#FA4CA5]' },
  { value: 'circle_sketch', label: 'Sketch Ring', badge: 'bg-white text-[#121114] border border-[#6B2CF5] rounded-full' },
  { value: 'outline_stroke', label: 'Outline', badge: 'bg-[#121114] text-white border border-white/40 font-black' },
  { value: 'gradient_text', label: 'Gradient', badge: 'bg-gradient-to-r from-[#6B2CF5] to-[#FA4CA5] text-white font-bold' },
  { value: 'shadow_3d', label: '3D Block', badge: 'bg-[#121114] text-[#D4F458] font-black' },
  { value: 'mono_badge', label: 'Mono Chip', badge: 'bg-[#121114] text-[#D4F458] font-mono' },
  { value: 'marker_highlight', label: 'Marker', badge: 'bg-[#D4F458]/70 text-[#121114] font-bold' },
];

export const WordStyleEditor: React.FC<WordStyleEditorProps> = ({ segment, onChange }) => {
  const [selectedWordId, setSelectedWordId] = useState<string | null>(
    segment.words[0]?.id ?? null
  );

  const selectedWord = segment.words.find((w) => w.id === selectedWordId) || segment.words[0];

  const updateWord = (wordId: string, patch: Partial<CaptionWord>) => {
    onChange({
      ...segment,
      words: segment.words.map((w) => (w.id === wordId ? { ...w, ...patch } : w)),
    });
  };

  const addWord = () => {
    const last = segment.words[segment.words.length - 1];
    const startSec = last ? Math.min(segment.endSec - 0.15, last.endSec) : segment.startSec;
    const endSec = Math.min(segment.endSec, startSec + 0.35);
    const newWord: CaptionWord = {
      id: uuidv4(),
      text: 'word',
      startSec: +startSec.toFixed(2),
      endSec: +endSec.toFixed(2),
      style: 'regular',
    };
    onChange({ ...segment, words: [...segment.words, newWord] });
    setSelectedWordId(newWord.id);
  };

  const deleteWord = (wordId: string) => {
    const remaining = segment.words.filter((w) => w.id !== wordId);
    onChange({ ...segment, words: remaining });
    setSelectedWordId(remaining[0]?.id ?? null);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#121114]">
          Words ({segment.words.length})
        </span>
        <button
          type="button"
          onClick={addWord}
          className="inline-flex items-center gap-1 rounded-full bg-[#121114] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#6B2CF5] transition"
        >
          <Plus className="h-3 w-3" /> Add Word
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E5DDD3] bg-[#FAF6F0] p-3 max-h-40 overflow-y-auto">
        {segment.words.length === 0 ? (
          <p className="text-xs text-[#6B645C]">No caption words in this beat yet.</p>
        ) : (
          segment.words.map((word) => {
            const isSelected = selectedWord?.id === word.id;
            const styleClass =
              word.style === 'highlight_box'
                ? 'bg-[#6B2CF5] text-white font-bold'
                : word.style === 'lime_sticker'
                ? 'bg-[#D4F458] text-[#121114] font-bold'
                : word.style === 'pink_glow'
                ? 'bg-[#121114] text-[#FA4CA5] font-bold'
                : word.style === 'serif_italic'
                ? 'bg-white text-[#6B2CF5] italic font-serif border border-[#E5DDD3]'
                : word.style === 'script'
                ? 'bg-[#D4F458]/50 text-[#121114] font-editorial-script text-sm'
                : word.style === 'underline'
                ? 'bg-white text-[#121114] font-bold border-b-2 border-[#FA4CA5]'
                : word.style === 'bold' || word.style === 'shadow_3d' || word.style === 'outline_stroke'
                ? 'bg-[#121114] text-white font-bold'
                : 'bg-white text-[#121114] border border-[#E5DDD3]';

            return (
              <button
                key={word.id}
                type="button"
                onClick={() => setSelectedWordId(word.id)}
                className={`rounded-lg px-2.5 py-1 text-xs transition ${styleClass} ${
                  isSelected ? 'ring-2 ring-[#FA4CA5] ring-offset-1' : 'opacity-90 hover:opacity-100'
                }`}
              >
                {word.text}
                {word.lineBreakAfter ? ' ↵' : ''}
              </button>
            );
          })
        )}
      </div>

      {selectedWord && (
        <div className="rounded-2xl border border-[#E5DDD3] bg-[#FAF6F0] p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={selectedWord.text}
              onChange={(e) => updateWord(selectedWord.id, { text: e.target.value })}
              className="flex-1 rounded-xl border border-[#D5C9BC] bg-white px-3 py-1.5 text-sm font-medium text-[#121114] focus:border-[#6B2CF5] focus:outline-none"
              placeholder="Caption word..."
            />
            <button
              type="button"
              onClick={() =>
                updateWord(selectedWord.id, { lineBreakAfter: !selectedWord.lineBreakAfter })
              }
              title="Line break after this word"
              className={`rounded-xl border p-2 text-xs transition ${
                selectedWord.lineBreakAfter
                  ? 'border-[#6B2CF5] bg-[#6B2CF5] text-white'
                  : 'border-[#D5C9BC] bg-white text-[#57524C]'
              }`}
            >
              <CornerDownLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteWord(selectedWord.id)}
              title="Delete word"
              className="rounded-xl border border-[#D5C9BC] bg-white p-2 text-[#57524C] hover:border-[#FA4CA5] hover:text-[#FA4CA5]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-[#6B645C] mb-1.5">
              Typography Style (14 Styles)
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateWord(selectedWord.id, { style: opt.value })}
                  className={`rounded-lg px-2 py-1.5 text-[10px] transition ${opt.badge} ${
                    selectedWord.style === opt.value
                      ? 'ring-2 ring-[#FA4CA5] ring-offset-1'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">Start (sec)</label>
              <input
                type="number"
                step="0.05"
                value={selectedWord.startSec}
                onChange={(e) =>
                  updateWord(selectedWord.id, { startSec: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-lg border border-[#D5C9BC] bg-white px-2 py-1 text-xs text-[#121114]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">End (sec)</label>
              <input
                type="number"
                step="0.05"
                value={selectedWord.endSec}
                onChange={(e) =>
                  updateWord(selectedWord.id, { endSec: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-lg border border-[#D5C9BC] bg-white px-2 py-1 text-xs text-[#121114]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
