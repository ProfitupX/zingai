import { Loader2, Send, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { apiUrl } from '../lib/apiClient';
import { ReelProject } from '../types/timeline';

interface AiEditPromptBarProps {
  project: ReelProject;
  sessionId?: string;
  clipId?: string;
  onUpdated: (project: ReelProject, summary: string) => void;
  compact?: boolean;
}

const QUICK_PROMPTS = [
  'Remove weak intro & keep smooth main flow',
  'Remove all transitions & SFX',
  'Use Hormozi Power Slam captions',
  'Remove motion graphics, captions only',
];

export const AiEditPromptBar: React.FC<AiEditPromptBarProps> = ({
  project,
  sessionId,
  clipId,
  onUpdated,
  compact = false,
}) => {
  const [instruction, setInstruction] = useState('');
  const [isApplying, setIsApplying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const runAiEdit = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || isApplying) return;

    setIsApplying(true);
    setErrMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch(apiUrl('/api/ai-edit-clip'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project,
          instruction: clean,
          sessionId,
          clipId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI edit failed');
      onUpdated(data.project, data.summary || 'Updated clip!');
      setStatusMsg(data.summary || 'Updated clip!');
      setInstruction('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to apply AI edit');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E5DDD3] bg-white p-3 space-y-2 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#6B2CF5]">
          <Sparkles className="h-3.5 w-3.5" />
          AI Live Edit (Say Any Change)
        </span>
        <span className="text-[9px] font-semibold text-[#6E675F]">Tanglish / English</span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runAiEdit(instruction);
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          disabled={isApplying}
          placeholder="e.g. first clip cut pannu, caption perusa podu..."
          className="flex-1 rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-2.5 py-1.5 text-xs text-[#121114] focus:border-[#6B2CF5] focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isApplying || !instruction.trim()}
          className="inline-flex items-center gap-1 rounded-xl bg-[#121114] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#6B2CF5] disabled:opacity-40 transition shrink-0"
        >
          {isApplying ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          {!compact && <span>Update</span>}
        </button>
      </form>

      <div className="flex flex-wrap gap-1">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            disabled={isApplying}
            onClick={() => runAiEdit(qp)}
            className="rounded-full border border-[#E5DDD3] bg-[#FAF6F0] px-2 py-0.5 text-[9px] font-semibold text-[#4A443F] hover:border-[#6B2CF5] hover:text-[#6B2CF5] disabled:opacity-50 transition"
          >
            {qp}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-[#D4F458]/35 px-2.5 py-1 text-[10px] font-bold text-[#121114]">
          ✓ {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl bg-[#FA4CA5]/15 px-2.5 py-1 text-[10px] font-semibold text-[#121114]">
          {errMsg}
        </div>
      )}
    </div>
  );
};
