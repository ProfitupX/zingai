import React, { useState } from 'react';
import { Plus, Trash2, CornerDownLeft } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { CaptionWord, TimelineSegment, WordStyle } from '../types/timeline';

interface WordStyleEditorProps {
  segment: TimelineSegment;
  onChange: (updated: TimelineSegment) => void;
}

const STYLE_OPTIONS: Array<{ value: WordStyle; label: string; badge: string }> = [
  { value: 'regular', label: 'Regular', badge: 'bg-zinc-700 text-white' },
  { value: 'bold', label: 'Bold', badge: 'bg-zinc-200 text-black font-bold' },
  { value: 'red_box', label: 'Red Box', badge: 'bg-[#E11D25] text-white font-bold' },
  { value: 'script', label: 'Script', badge: 'bg-amber-500/20 text-amber-300 italic' },
  { value: 'bold_underline', label: 'Underline', badge: 'bg-zinc-800 text-white border-b-2 border-[#E11D25]' },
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
      text: 'new',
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Tanglish Kinetic Words ({segment.words.length})
        </span>
        <button
          type="button"
          onClick={addWord}
          className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
        >
          <Plus className="h-3 w-3" /> Add Word
        </button>
      </div>

      {/* Word pills */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 max-h-48 overflow-y-auto">
        {segment.words.length === 0 ? (
          <p className="text-xs text-zinc-500">No caption words in this segment yet.</p>
        ) : (
          segment.words.map((word) => {
            const isSelected = selectedWord?.id === word.id;
            const styleClass =
              word.style === 'red_box'
                ? 'bg-[#E11D25] text-white font-bold'
                : word.style === 'script'
                ? 'bg-zinc-800 text-amber-200 font-editorial-script text-sm'
                : word.style === 'bold_underline'
                ? 'bg-zinc-800 text-white font-bold border-b-2 border-[#E11D25]'
                : word.style === 'bold'
                ? 'bg-zinc-700 text-white font-bold'
                : 'bg-zinc-800/80 text-zinc-200';

            return (
              <button
                key={word.id}
                type="button"
                onClick={() => setSelectedWordId(word.id)}
                className={`rounded-md px-2.5 py-1 text-xs transition ${styleClass} ${
                  isSelected ? 'ring-2 ring-white ring-offset-1 ring-offset-zinc-950' : 'opacity-85 hover:opacity-100'
                }`}
              >
                {word.text}
                {word.lineBreakAfter ? ' ↵' : ''}
              </button>
            );
          })
        )}
      </div>

      {/* Selected Word Inspector */}
      {selectedWord && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={selectedWord.text}
              onChange={(e) => updateWord(selectedWord.id, { text: e.target.value })}
              className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-medium text-white focus:border-[#E11D25] focus:outline-none"
              placeholder="Tanglish word..."
            />
            <button
              type="button"
              onClick={() =>
                updateWord(selectedWord.id, { lineBreakAfter: !selectedWord.lineBreakAfter })
              }
              title="Break caption phrase after this word"
              className={`rounded-lg border p-2 text-xs transition ${
                selectedWord.lineBreakAfter
                  ? 'border-[#E11D25] bg-[#E11D25]/20 text-[#E11D25]'
                  : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              <CornerDownLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteWord(selectedWord.id)}
              title="Delete word"
              className="rounded-lg border border-zinc-700 bg-zinc-800 p-2 text-zinc-400 hover:border-red-500/60 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">
              Typography Style
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateWord(selectedWord.id, { style: opt.value })}
                  className={`rounded-md px-2 py-1.5 text-[11px] transition ${opt.badge} ${
                    selectedWord.style === opt.value
                      ? 'ring-2 ring-white'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Start (sec)</label>
              <input
                type="number"
                step="0.05"
                value={selectedWord.startSec}
                onChange={(e) =>
                  updateWord(selectedWord.id, { startSec: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">End (sec)</label>
              <input
                type="number"
                step="0.05"
                value={selectedWord.endSec}
                onChange={(e) =>
                  updateWord(selectedWord.id, { endSec: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
