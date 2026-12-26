import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiUrl, getApiBaseUrl, parseApiJson } from '../lib/apiClient';
import { IS_OWNER_LOCAL_MODE } from '../lib/appMode';
import { exportReelInBrowser } from '../lib/browserMp4Exporter';
import { ReelProject } from '../types/timeline';

interface ExportModalProps {
  project: ReelProject;
  onClose: () => void;
  onExportDone?: () => void;
}

interface RenderState {
  status: 'queued' | 'bundling' | 'rendering' | 'done' | 'error';
  progress: number;
  stageLabel?: string;
  outputUrl?: string;
  downloadName?: string;
  resolutionLabel?: string;
  error?: string;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  onClose,
  onExportDone,
}) => {
  const { session } = useAuth();
  const [jobId, setJobId] = useState<string | null>(null);
  const [renderState, setRenderState] = useState<RenderState>({
    status: 'queued',
    progress: 0,
  });
  const notifiedDoneRef = useRef(false);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const useBrowserRender =
      (!IS_OWNER_LOCAL_MODE && !getApiBaseUrl()) ||
      project.videoUrl.startsWith('blob:') ||
      !project.sourceVideoPath;

    async function startRender() {
      if (useBrowserRender) {
        try {
          setRenderState({
            status: 'bundling',
            progress: 2,
            stageLabel: 'Starting device export engine...',
          });
          const res = await exportReelInBrowser({
            project,
            accessToken: session?.access_token,
            onProgress: (p) => {
              if (!cancelled) {
                setRenderState({
                  status: 'rendering',
                  progress: p.progressPct,
                  stageLabel: p.stageLabel,
                });
              }
            },
          });
          if (cancelled) return;
          if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
          const objUrl = URL.createObjectURL(res.blob);
          blobUrlRef.current = objUrl;
          setRenderState({
            status: 'done',
            progress: 100,
            outputUrl: objUrl,
            downloadName: res.fileName,
            resolutionLabel: `${res.width}×${res.height}`,
          });
          if (!notifiedDoneRef.current) {
            notifiedDoneRef.current = true;
            onExportDone?.();
          }
        } catch (err) {
          if (!cancelled) {
            setRenderState({
              status: 'error',
              progress: 0,
              error: err instanceof Error ? err.message : 'Export failed',
            });
          }
        }
        return;
      }

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }
        const res = await fetch(apiUrl('/api/render'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ project }),
        });
        const data = await parseApiJson<{ jobId: string }>(res, 'Failed to start render');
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
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [project]);

  useEffect(() => {
    if (!jobId) return;
    let active = true;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(apiUrl(`/api/render/${jobId}`));
        const data = await parseApiJson<RenderState>(res, 'Failed to check export status');
        if (!active) return;
        setRenderState(data);
        if (data.status === 'done' && !notifiedDoneRef.current) {
          notifiedDoneRef.current = true;
          onExportDone?.();
        }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143A]/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-[28px] border-2 border-[#17143A] bg-[#F4F2FF] p-6 shadow-[8px_8px_0px_#BFFF0A] text-[#17143A]">
        <div className="flex items-start justify-between mb-4 gap-3">
          <div>
            <span className="inline-block rounded-full border border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5 text-[10px] font-black uppercase mb-1.5">
              1080×1920 Full HD Export
            </span>
            <h3 className="font-varen-display text-2xl uppercase leading-none">
              EXPORTING YOUR REEL
            </h3>
            <p className="text-xs font-semibold text-[#17143A]/70 mt-1">
              30fps • H.264 MP4 • Visuals &amp; Studio Audio
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border-2 border-[#17143A] bg-white p-1.5 text-[#17143A] hover:bg-[#FF7BCA] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderState.status === 'error' ? (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#FF5A3C]/20 p-4 text-xs text-[#17143A] flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#FF5A3C] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Render Failed</p>
              <p className="mt-1 font-medium">{renderState.error}</p>
            </div>
          </div>
        ) : renderState.status === 'done' && renderState.outputUrl ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] p-3 text-xs font-extrabold text-[#17143A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Export ready in full {renderState.resolutionLabel || '1080×1920'} HD!
              </span>
            </div>
            <video
              src={
                renderState.outputUrl.startsWith('blob:')
                  ? renderState.outputUrl
                  : apiUrl(renderState.outputUrl)
              }
              controls
              className="mx-auto max-h-72 rounded-2xl border-2 border-[#17143A] bg-black"
            />
            <a
              href={
                renderState.outputUrl.startsWith('blob:')
                  ? renderState.outputUrl
                  : apiUrl(renderState.outputUrl)
              }
              download={
                renderState.downloadName || `${project.title.replace(/\s+/g, '_')}_reel.mp4`
              }
              className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-[#17143A] bg-[#17143A] px-4 py-3 text-sm font-extrabold text-[#BFFF0A] shadow-[4px_4px_0px_#5546FF] hover:bg-[#5546FF] hover:text-white transition"
            >
              <Download className="h-4 w-4" />
              Download MP4 to Device
            </a>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-bold text-[#17143A]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5546FF]" />
                {renderState.stageLabel
                  ? renderState.stageLabel
                  : renderState.status === 'bundling'
                    ? 'Preparing video render engine...'
                    : renderState.status === 'rendering'
                      ? 'Rendering frames & mixing audio...'
                      : 'Starting export job...'}
              </span>
              <span className="font-mono font-black text-[#5546FF]">{renderState.progress}%</span>
            </div>
            <div className="h-3.5 w-full overflow-hidden rounded-full border-2 border-[#17143A] bg-white">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#5546FF] via-[#FF7BCA] to-[#BFFF0A] transition-all duration-300"
                style={{ width: `${renderState.progress}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
