import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2, X, AlertTriangle } from 'lucide-react';
import { ReelProject } from '../types/timeline';

interface ExportModalProps {
  project: ReelProject;
  onClose: () => void;
}

interface RenderState {
  status: 'queued' | 'bundling' | 'rendering' | 'done' | 'error';
  progress: number;
  outputUrl?: string;
  error?: string;
}

export const ExportModal: React.FC<ExportModalProps> = ({ project, onClose }) => {
  const [jobId, setJobId] = useState<string | null>(null);
  const [renderState, setRenderState] = useState<RenderState>({
    status: 'queued',
    progress: 0,
  });

  useEffect(() => {
    let cancelled = false;

    async function startRender() {
      try {
        const res = await fetch('/api/render', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to start render');
        if (!cancelled) setJobId(data.jobId);
      } catch (err) {
        if (!cancelled) {
          setRenderState({
            status: 'error',
            progress: 0,
            error: err instanceof Error ? err.message : 'Export failed',
          });
        }
      }
    }

    startRender();
    return () => {
      cancelled = true;
    };
  }, [project]);

  useEffect(() => {
    if (!jobId) return;
    let active = true;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/render/${jobId}`);
        const data = await res.json();
        if (!active) return;
        setRenderState(data);
        if (data.status === 'done' || data.status === 'error') {
          clearInterval(timer);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 900);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [jobId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#141418] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-white">Exporting 1080×1920 Reel</h3>
            <p className="text-xs text-zinc-400">30fps • H.264 MP4 • Tanglish Motion Graphics</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderState.status === 'error' ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Render Failed</p>
              <p className="mt-1 opacity-90">{renderState.error}</p>
            </div>
          </div>
        ) : renderState.status === 'done' && renderState.outputUrl ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Export ready! Your Reel is rendered in full 1080×1920 HD.</span>
            </div>
            <video
              src={renderState.outputUrl}
              controls
              className="mx-auto max-h-72 rounded-xl border border-zinc-800 bg-black"
            />
            <a
              href={renderState.outputUrl}
              download={`${project.title.replace(/\s+/g, '_')}_reel.mp4`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E11D25] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#D91414] transition"
            >
              <Download className="h-4 w-4" />
              Download MP4
            </a>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-zinc-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E11D25]" />
                {renderState.status === 'bundling'
                  ? 'Preparing Remotion engine...'
                  : renderState.status === 'rendering'
                  ? 'Rendering frames & mixing SFX...'
                  : 'Starting render job...'}
              </span>
              <span className="font-mono font-semibold text-white">{renderState.progress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9E0B0F] to-[#E11D25] transition-all duration-300"
                style={{ width: `${renderState.progress}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
