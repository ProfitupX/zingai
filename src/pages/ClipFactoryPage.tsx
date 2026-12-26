import { Player, PlayerRef } from '@remotion/player';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Film,
  Flame,
  FolderOpen,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ReelComposition } from '../remotion/ReelComposition';
import { AiEditPromptBar } from '../components/AiEditPromptBar';
import { ManualTimelineEditor } from '../components/ManualTimelineEditor';
import {
  CAPTION_TEMPLATES,
  CaptionTemplate,
  applyMixStylesToWords,
} from '../types/captionTemplates';
import {
  ClipCandidate,
  ClipFactorySession,
  ClipLengthPreset,
  FolderVideoItem,
  FramingMode,
} from '../types/clipFactory';
import { MAJOR_LANGUAGE_PRESETS } from '../types/languages';
import { CaptionMode, DEFAULT_STYLE_DNA, ReelProject, TimelineSegment } from '../types/timeline';

interface ClipFactoryPageProps {
  onOpenInStudio: (project: ReelProject) => void;
}

const DEFAULT_FOLDER_PATH = '';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ClipFactoryPage: React.FC<ClipFactoryPageProps> = ({ onOpenInStudio }) => {
  const [folderPath, setFolderPath] = useState(DEFAULT_FOLDER_PATH);
  const [resolvedFolder, setResolvedFolder] = useState(DEFAULT_FOLDER_PATH);
  const [folderVideos, setFolderVideos] = useState<FolderVideoItem[]>([]);
  const [selectedVideoPath, setSelectedVideoPath] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);

  const [languageId, setLanguageId] = useState<string>('tanglish');
  const [customLanguageName, setCustomLanguageName] = useState<string>('');
  const [captionMode, setCaptionMode] = useState<CaptionMode>('spoken_romanized');
  const [framingMode, setFramingMode] = useState<FramingMode>('portrait_crop');
  const [lengthPreset, setLengthPreset] = useState<ClipLengthPreset>('auto');
  const [targetClipCount, setTargetClipCount] = useState<number>(4);
  const [templateOverrideId, setTemplateOverrideId] = useState<string>('auto');
  const [removeSilences, setRemoveSilences] = useState<boolean>(true);
  const [fastPace, setFastPace] = useState<boolean>(true);

  const [sessions, setSessions] = useState<ClipFactorySession[]>([]);
  const [activeSession, setActiveSession] = useState<ClipFactorySession | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [clipHistory, setClipHistory] = useState<
    Record<string, { undo: ReelProject[]; redo: ReelProject[] }>
  >({});

  const [isFindingClips, setIsFindingClips] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [busyClipIds, setBusyClipIds] = useState<Record<string, string>>({});
  const [renderProgressMap, setRenderProgressMap] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playerRef = useRef<PlayerRef>(null);

  const loadSavedSessions = async () => {
    try {
      const res = await fetch('/api/factory/sessions');
      if (res.ok) {
        const data = await res.json();
        const list: ClipFactorySession[] = data.sessions || [];
        setSessions(list);
        if (!activeSession && list.length > 0) {
          setActiveSession(list[0]);
          const firstReady = list[0].clips.find((c) => c.project) || list[0].clips[0];
          if (firstReady) setSelectedClipId(firstReady.id);
        }
      }
    } catch {
      // Ignore network hiccup
    }
  };

  const handleScanFolder = async (pathToScan = folderPath) => {
    setIsScanning(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/factory/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: pathToScan }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to scan folder');

      setResolvedFolder(data.resolvedFolder || pathToScan);
      const vids: FolderVideoItem[] = data.videos || [];
      setFolderVideos(vids);
      if (data.matchedFile) {
        setSelectedVideoPath(data.matchedFile);
      } else if (vids.length > 0) {
        setSelectedVideoPath(vids[0].fullPath);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Folder scan failed');
    } finally {
      setIsScanning(false);
    }
  };

  useEffect(() => {
    loadSavedSessions();
    handleScanFolder(DEFAULT_FOLDER_PATH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedClip: ClipCandidate | null = useMemo(() => {
    if (!activeSession) return null;
    return (
      activeSession.clips.find((c) => c.id === selectedClipId) ||
      activeSession.clips[0] ||
      null
    );
  }, [activeSession, selectedClipId]);

  const activeProject = selectedClip?.project || null;

  const selectedSegment: TimelineSegment | null = useMemo(() => {
    if (!activeProject) return null;
    return (
      activeProject.segments.find((s) => s.id === selectedSegId) ||
      activeProject.segments[0] ||
      null
    );
  }, [activeProject, selectedSegId]);

  const activeClipHistory = selectedClip
    ? clipHistory[selectedClip.id] || { undo: [], redo: [] }
    : { undo: [], redo: [] };

  const persistClipProject = async (
    sessionId: string,
    clipId: string,
    proj: ReelProject,
    templateId?: string
  ) => {
    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === clipId
                ? {
                    ...c,
                    ...(templateId ? { suggestedTemplateId: templateId } : {}),
                    project: proj,
                  }
                : c
            ),
          }
        : prev
    );

    await fetch('/api/factory/update-clip-project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, clipId, project: proj }),
    });
  };

  const commitClipProjectEdit = async (
    clipId: string,
    nextProject: ReelProject,
    templateId?: string
  ) => {
    if (!activeSession) return;
    const targetClip = activeSession.clips.find((c) => c.id === clipId);
    const prevProject = targetClip?.project;

    if (prevProject) {
      setClipHistory((prev) => {
        const cur = prev[clipId] || { undo: [], redo: [] };
        return {
          ...prev,
          [clipId]: {
            undo: [...cur.undo, prevProject].slice(-30),
            redo: [],
          },
        };
      });
    }

    await persistClipProject(activeSession.id, clipId, nextProject, templateId);
  };

  const handleUndoClip = async (clipId = selectedClip?.id) => {
    if (!activeSession || !clipId) return;
    const curHist = clipHistory[clipId];
    const currentClip = activeSession.clips.find((c) => c.id === clipId);
    if (!curHist || curHist.undo.length === 0 || !currentClip?.project) return;

    const restored = curHist.undo[curHist.undo.length - 1];
    setClipHistory((prev) => ({
      ...prev,
      [clipId]: {
        undo: curHist.undo.slice(0, -1),
        redo: [...curHist.redo, currentClip.project!].slice(-30),
      },
    }));
    await persistClipProject(activeSession.id, clipId, restored, restored.style.id);
  };

  const handleRedoClip = async (clipId = selectedClip?.id) => {
    if (!activeSession || !clipId) return;
    const curHist = clipHistory[clipId];
    const currentClip = activeSession.clips.find((c) => c.id === clipId);
    if (!curHist || curHist.redo.length === 0 || !currentClip?.project) return;

    const restored = curHist.redo[curHist.redo.length - 1];
    setClipHistory((prev) => ({
      ...prev,
      [clipId]: {
        undo: [...curHist.undo, currentClip.project!].slice(-30),
        redo: curHist.redo.slice(0, -1),
      },
    }));
    await persistClipProject(activeSession.id, clipId, restored, restored.style.id);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedoClip();
        } else {
          handleUndoClip();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedoClip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAnalyzeBigVideo = async () => {
    if (!selectedVideoPath) {
      setErrorMsg('Please scan a folder and pick a video file first.');
      return;
    }
    setIsFindingClips(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/factory/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceFolder: resolvedFolder,
          videoPath: selectedVideoPath,
          languageId,
          customLanguageName: languageId === 'custom' ? customLanguageName : undefined,
          captionMode,
          framingMode,
          lengthPreset,
          targetClipCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to analyze big video');
      setActiveSession(data.session);
      setSelectedClipId(data.session.clips[0]?.id || null);
      loadSavedSessions();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Big video clip detection failed');
    } finally {
      setIsFindingClips(false);
    }
  };

  const produceSingleClip = async (
    session: ClipFactorySession,
    clip: ClipCandidate
  ): Promise<ClipFactorySession> => {
    setBusyClipIds((prev) => ({
      ...prev,
      [clip.id]: 'Extracting 9:16 + Tanglish Captions & Motion...',
    }));
    try {
      const res = await fetch('/api/factory/produce-clip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.id,
          clipId: clip.id,
          framingMode,
          languageId,
          customLanguageName: languageId === 'custom' ? customLanguageName : undefined,
          captionMode,
          templateIdOverride:
            templateOverrideId === 'auto' ? clip.suggestedTemplateId : templateOverrideId,
          baseStyle: DEFAULT_STYLE_DNA,
          removeSilences,
          fastPace,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Clip production failed');
      setActiveSession(data.session);
      setSelectedClipId(clip.id);
      loadSavedSessions();
      return data.session as ClipFactorySession;
    } finally {
      setBusyClipIds((prev) => {
        const copy = { ...prev };
        delete copy[clip.id];
        return copy;
      });
    }
  };

  const handleProduceFirstBestReel = async () => {
    if (!activeSession || activeSession.clips.length === 0) return;
    setErrorMsg(null);
    const firstClip = activeSession.clips[0];
    try {
      await produceSingleClip(activeSession, firstClip);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build first Reel');
    }
  };

  const handleBatchProduceAll = async () => {
    if (!activeSession || activeSession.clips.length === 0) return;
    setIsBatchRunning(true);
    setErrorMsg(null);
    let currentSession = activeSession;
    try {
      for (const clip of activeSession.clips) {
        if (clip.status === 'ready' || clip.status === 'exported') continue;
        currentSession = await produceSingleClip(currentSession, clip);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch processing hit an error');
    } finally {
      setIsBatchRunning(false);
    }
  };

  const renderAndSaveClipMp4 = async (
    session: ClipFactorySession,
    clip: ClipCandidate
  ): Promise<void> => {
    if (!clip.project) return;
    setBusyClipIds((prev) => ({ ...prev, [clip.id]: 'Rendering 1080p Reel MP4...' }));
    setRenderProgressMap((prev) => ({ ...prev, [clip.id]: 5 }));

    try {
      const startRes = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: clip.project,
          exportToFolder: session.sourceFolder,
          exportFileName: `Reel_${clip.index}_${clip.title}`,
        }),
      });
      const startData = await startRes.json();
      if (!startRes.ok) throw new Error(startData.error || 'Failed to start render');
      const jobId: string = startData.jobId;

      await new Promise<void>((resolve, reject) => {
        const timer = setInterval(async () => {
          try {
            const stRes = await fetch(`/api/render/${jobId}`);
            const st = await stRes.json();
            setRenderProgressMap((prev) => ({ ...prev, [clip.id]: st.progress || 10 }));

            if (st.status === 'done') {
              clearInterval(timer);
              const upRes = await fetch('/api/factory/update-clip-project', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sessionId: session.id,
                  clipId: clip.id,
                  outputUrl: st.outputUrl,
                  exportedFilePath: st.exportedFilePath,
                  status: 'exported',
                }),
              });
              if (upRes.ok) {
                const upData = await upRes.json();
                setActiveSession(upData.session);
                loadSavedSessions();
              }
              resolve();
            } else if (st.status === 'error') {
              clearInterval(timer);
              reject(new Error(st.error || 'Render error'));
            }
          } catch (e) {
            clearInterval(timer);
            reject(e);
          }
        }, 1200);
      });
    } finally {
      setBusyClipIds((prev) => {
        const copy = { ...prev };
        delete copy[clip.id];
        return copy;
      });
    }
  };

  const handleExportAllReady = async () => {
    if (!activeSession) return;
    const readyList = activeSession.clips.filter((c) => c.project && c.status === 'ready');
    if (readyList.length === 0) return;
    setIsBatchRunning(true);
    setErrorMsg(null);
    try {
      for (const clip of readyList) {
        await renderAndSaveClipMp4(activeSession, clip);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch export failed');
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleSwapPreviewTemplate = async (tpl: CaptionTemplate) => {
    if (!activeSession || !selectedClip || !selectedClip.project) return;
    const proj = selectedClip.project;
    const updatedProject: ReelProject = {
      ...proj,
      style: {
        ...proj.style,
        captionXPct: 50,
        captionYPct: DEFAULT_STYLE_DNA.captionYPct,
        captionAlign: 'center',
        ...tpl.patch,
        id: tpl.id,
        presetName: tpl.name,
      },
      segments: proj.segments.map((seg) => ({
        ...seg,
        captionAnimation: tpl.patch.captionAnimation,
        words: applyMixStylesToWords(seg.words, tpl),
      })),
    };

    await commitClipProjectEdit(selectedClip.id, updatedProject, tpl.id);
  };

  const handleDeleteSession = async (id: string) => {
    await fetch(`/api/factory/sessions/${id}`, { method: 'DELETE' });
    if (activeSession?.id === id) {
      setActiveSession(null);
      setSelectedClipId(null);
    }
    loadSavedSessions();
  };

  const readyCount = activeSession
    ? activeSession.clips.filter((c) => c.status === 'ready' || c.status === 'exported').length
    : 0;

  return (
    <div className="flex flex-1 overflow-hidden bg-[#F7F1EB] text-[#121114]">
      {/* LEFT PANEL: Folder Scanner + Auto-Settings + Saved Sessions */}
      <aside className="w-88 shrink-0 border-r border-[#E5DDD3] bg-[#F7F1EB] p-4 overflow-y-auto space-y-4">
        {/* Local Folder Path Scanner */}
        <div className="rounded-2xl border border-[#E5DDD3] bg-white p-3.5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#121114]">
              <FolderOpen className="h-4 w-4 text-[#6B2CF5]" />
              Local Video Folder
            </span>
            <span className="rounded-full bg-[#D4F458] px-2 py-0.5 text-[9px] font-black uppercase text-[#121114]">
              Direct Disk
            </span>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="C:\Users\...\bigvideoedit"
              className="w-full rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-3 py-2 text-xs font-medium text-[#121114] focus:border-[#6B2CF5] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleScanFolder(folderPath)}
              disabled={isScanning}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#121114] px-4 py-2 text-xs font-bold text-white hover:bg-[#6B2CF5] disabled:opacity-50 transition"
            >
              {isScanning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {isScanning ? 'Scanning Folder...' : 'Scan Local Folder'}
            </button>
          </div>

          {folderVideos.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#6E675F]">
                Found {folderVideos.length} Video(s) in Folder:
              </div>
              {folderVideos.map((vid) => {
                const active = vid.fullPath === selectedVideoPath;
                return (
                  <button
                    key={vid.fullPath}
                    type="button"
                    onClick={() => setSelectedVideoPath(vid.fullPath)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-[#6B2CF5] bg-[#6B2CF5]/8 ring-2 ring-[#6B2CF5]/25'
                        : 'border-[#E5DDD3] bg-[#FAF6F0] hover:border-[#6B2CF5]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#121114]">
                        {vid.name}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#121114] px-2 py-0.5 text-[9px] font-bold text-[#D4F458]">
                        {formatTime(vid.durationSec)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-[#6E675F]">
                      <span>
                        {vid.width}×{vid.height}
                      </span>
                      <span>•</span>
                      <span>{vid.fps}fps</span>
                      <span>•</span>
                      <span>{formatBytes(vid.sizeBytes)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Reels Auto-Generation Config */}
        <div className="rounded-2xl border border-[#E5DDD3] bg-white p-3.5 shadow-sm space-y-3">
          <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#121114]">
            <Wand2 className="h-4 w-4 text-[#FA4CA5]" />
            Auto-Reels Config
          </span>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6E675F] mb-1">
              Caption & Hook Language
            </label>
            <select
              value={languageId}
              onChange={(e) => setLanguageId(e.target.value)}
              className="w-full rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#121114] focus:border-[#6B2CF5] focus:outline-none"
            >
              {MAJOR_LANGUAGE_PRESETS.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label}
                </option>
              ))}
              <option value="custom">Other World Language (Custom)</option>
            </select>
            {languageId === 'custom' && (
              <input
                type="text"
                value={customLanguageName}
                onChange={(e) => setCustomLanguageName(e.target.value)}
                placeholder="e.g. Arabiglish, Singlish, Franglish..."
                className="mt-1.5 w-full rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-3 py-1.5 text-xs"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCaptionMode('spoken_romanized')}
              className={`rounded-xl px-2 py-1.5 text-[11px] font-bold border transition ${
                captionMode === 'spoken_romanized'
                  ? 'border-[#6B2CF5] bg-[#6B2CF5] text-white'
                  : 'border-[#E5DDD3] bg-[#FAF6F0] text-[#121114]'
              }`}
            >
              Spoken Romanized
            </button>
            <button
              type="button"
              onClick={() => setCaptionMode('adapt_to_language')}
              className={`rounded-xl px-2 py-1.5 text-[11px] font-bold border transition ${
                captionMode === 'adapt_to_language'
                  ? 'border-[#6B2CF5] bg-[#6B2CF5] text-white'
                  : 'border-[#E5DDD3] bg-[#FAF6F0] text-[#121114]'
              }`}
            >
              Translate to Tanglish
            </button>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6E675F] mb-1">
              9:16 Video Framing (For Wide/4K Video)
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setFramingMode('portrait_crop')}
                className={`rounded-xl px-2.5 py-2 text-[11px] font-bold border text-left transition ${
                  framingMode === 'portrait_crop'
                    ? 'border-[#121114] bg-[#121114] text-[#D4F458]'
                    : 'border-[#E5DDD3] bg-[#FAF6F0] text-[#121114]'
                }`}
              >
                <div>9:16 Full Crop</div>
                <div className="text-[9px] font-normal opacity-75">Crisp center vertical</div>
              </button>
              <button
                type="button"
                onClick={() => setFramingMode('landscape_blurred')}
                className={`rounded-xl px-2.5 py-2 text-[11px] font-bold border text-left transition ${
                  framingMode === 'landscape_blurred'
                    ? 'border-[#121114] bg-[#121114] text-[#D4F458]'
                    : 'border-[#E5DDD3] bg-[#FAF6F0] text-[#121114]'
                }`}
              >
                <div>16:9 + Blur BG</div>
                <div className="text-[9px] font-normal opacity-75">Keep full wide frame</div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6E675F] mb-1">
                Clip Length
              </label>
              <select
                value={lengthPreset}
                onChange={(e) => setLengthPreset(e.target.value as ClipLengthPreset)}
                className="w-full rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="auto">Auto (18–55s)</option>
                <option value="short_15_30">Punchy (15–30s)</option>
                <option value="story_30_55">Story (30–55s)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6E675F] mb-1">
                Reels Count
              </label>
              <select
                value={targetClipCount}
                onChange={(e) => setTargetClipCount(Number(e.target.value))}
                className="w-full rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value={1}>1 Best Reel First</option>
                <option value={3}>3 Reels</option>
                <option value={4}>4 Reels</option>
                <option value={6}>6 Reels</option>
                <option value={8}>8 Reels</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6E675F] mb-1">
              Caption Mix Style
            </label>
            <select
              value={templateOverrideId}
              onChange={(e) => setTemplateOverrideId(e.target.value)}
              className="w-full rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="auto">AI Auto-Match Best Template</option>
              {CAPTION_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.tag})
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2 rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={removeSilences}
              onChange={(e) => setRemoveSilences(e.target.checked)}
              className="mt-0.5 accent-[#6B2CF5]"
            />
            <span className="text-[11px] leading-snug">
              <strong className="block text-[#121114]">
                Gapless Cuts (Cut &apos;uhh/ahh&apos; &amp; Pauses)
              </strong>
              <span className="text-[#6E675F]">
                Removes thinking pauses (&gt;0.36s), &quot;uhh/ahh&quot; fillers, applause &amp; joins tightly
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2 rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={fastPace}
              onChange={(e) => setFastPace(e.target.checked)}
              className="mt-0.5 accent-[#6B2CF5]"
            />
            <span className="text-[11px] leading-snug">
              <strong className="block text-[#121114]">
                Fast Flow (1.07x Crisp Speech)
              </strong>
              <span className="text-[#6E675F]">
                Gently speeds slow talking into confident continuous Reels pace
              </span>
            </span>
          </label>

          <button
            type="button"
            disabled={!selectedVideoPath || isFindingClips}
            onClick={handleAnalyzeBigVideo}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#6B2CF5] px-4 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-[#571CE0] disabled:opacity-50 transition"
          >
            {isFindingClips ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Scissors className="h-4 w-4" />
            )}
            {isFindingClips
              ? 'Scanning Audio for Viral Clips...'
              : '1. Find Viral Reels Clips'}
          </button>
        </div>

        {/* Saved Sessions */}
        {sessions.length > 0 && (
          <div className="rounded-2xl border border-[#E5DDD3] bg-white p-3.5 shadow-sm space-y-2">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#6E675F]">
              Saved Clip Sessions ({sessions.length})
            </span>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2 text-xs ${
                    activeSession?.id === s.id
                      ? 'border-[#6B2CF5] bg-[#6B2CF5]/5'
                      : 'border-[#E5DDD3] bg-[#FAF6F0]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSession(s);
                      setSelectedClipId(s.clips[0]?.id || null);
                    }}
                    className="flex-1 text-left truncate font-semibold"
                  >
                    {s.sourceName} ({s.clips.length} clips)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s.id)}
                    className="text-[#6E675F] hover:text-red-600 p-1"
                    title="Delete session"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-[#FA4CA5] bg-[#FA4CA5]/15 p-3 text-xs font-semibold text-[#121114]">
            {errorMsg}
          </div>
        )}
      </aside>

      {/* CENTER: Ranked Viral Clips List + Batch Controls */}
      <main className="flex-1 flex flex-col overflow-hidden border-r border-[#E5DDD3]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DDD3] bg-white px-5 py-3.5">
          <div>
            <h1 className="font-display-tight text-lg uppercase tracking-tight text-[#121114]">
              Big Video → Shorts & Reels Factory
            </h1>
            <p className="text-xs text-[#6E675F]">
              {activeSession
                ? `${activeSession.sourceName} (${formatTime(activeSession.sourceDurationSec)}) • ${
                    activeSession.clips.length
                  } viral cuts detected • ${readyCount} auto-edited`
                : 'Scan a local folder on the left and click "1. Find Viral Reels Clips"'}
            </p>
          </div>

          {activeSession && activeSession.clips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeSession.clips[0].status === 'pending' && (
                <button
                  type="button"
                  disabled={Boolean(busyClipIds[activeSession.clips[0].id]) || isBatchRunning}
                  onClick={handleProduceFirstBestReel}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#D4F458] px-4 py-2 text-xs font-extrabold text-[#121114] hover:brightness-95 disabled:opacity-50 transition"
                >
                  <Flame className="h-3.5 w-3.5" />
                  Create Reel #1 First
                </button>
              )}

              <button
                type="button"
                disabled={isBatchRunning || Object.keys(busyClipIds).length > 0}
                onClick={handleBatchProduceAll}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#6B2CF5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#571CE0] disabled:opacity-50 transition"
              >
                {isBatchRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Auto-Edit ALL Clips
              </button>

              {readyCount > 0 && (
                <button
                  type="button"
                  disabled={isBatchRunning || Object.keys(busyClipIds).length > 0}
                  onClick={handleExportAllReady}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#121114] px-4 py-2 text-xs font-bold text-white hover:bg-[#6B2CF5] disabled:opacity-50 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Ready MP4s to Folder
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {!activeSession ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
              <div className="h-14 w-14 rounded-2xl bg-[#121114] text-[#D4F458] flex items-center justify-center">
                <Film className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-extrabold text-[#121114]">
                Turn Any Long Folder Video into Viral Tanglish Reels
              </h2>
              <p className="text-xs text-[#6E675F] leading-relaxed">
                Point to your local folder (like <code className="bg-white px-1.5 py-0.5 rounded">~/Videos/long-form-footage</code>), detect the top standalone Reel hooks, and auto-create Clip #1 or batch all Shorts with 9:16 framing, 7+ mixed typography captions, motion graphics, and synthesized BGM/SFX.
              </p>
            </div>
          ) : (
            activeSession.clips.map((clip) => {
              const isSelected = selectedClip?.id === clip.id;
              const busyMsg = busyClipIds[clip.id];
              const renderPct = renderProgressMap[clip.id];

              return (
                <div
                  key={clip.id}
                  onClick={() => setSelectedClipId(clip.id)}
                  className={`cursor-pointer rounded-2xl border bg-white p-4 transition ${
                    isSelected
                      ? 'border-[#6B2CF5] ring-2 ring-[#6B2CF5]/25 shadow-md'
                      : 'border-[#E5DDD3] hover:border-[#6B2CF5]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#121114] px-2.5 py-0.5 text-[10px] font-extrabold text-[#D4F458]">
                          #{clip.index} {clip.index === 1 ? '★ BEST REEL' : 'REEL'}
                        </span>
                        <span className="rounded-full bg-[#6B2CF5]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#6B2CF5]">
                          Score {clip.viralScore}/100
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E675F]">
                          <Clock className="h-3 w-3" />
                          {formatTime(clip.startSec)} – {formatTime(clip.endSec)} ({clip.durationSec}s)
                        </span>
                        <span className="rounded-full bg-[#FAF6F0] border border-[#E5DDD3] px-2 py-0.5 text-[10px] font-semibold text-[#121114]">
                          {clip.topicTag}
                        </span>
                      </div>

                      <h3 className="text-sm font-extrabold text-[#121114]">{clip.title}</h3>
                      {clip.hookLine && (
                        <p className="text-xs font-semibold text-[#6B2CF5]">
                          Hook: “{clip.hookLine}”
                        </p>
                      )}
                      <p className="text-[11px] text-[#6E675F]">{clip.whyViral}</p>
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-2">
                      {busyMsg ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6B2CF5]/12 px-3 py-1.5 text-[11px] font-bold text-[#6B2CF5]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          {renderPct ? `${renderPct}%` : 'Processing...'}
                        </span>
                      ) : clip.status === 'exported' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D4F458] px-3 py-1 text-[11px] font-extrabold text-[#121114]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Exported MP4
                        </span>
                      ) : clip.status === 'ready' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#6B2CF5] px-3 py-1 text-[11px] font-bold text-white">
                          <Play className="h-3 w-3" />
                          Ready to Preview
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            produceSingleClip(activeSession, clip);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#121114] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#6B2CF5] transition"
                        >
                          <Wand2 className="h-3 w-3" />
                          Auto-Create Reel
                        </button>
                      )}
                    </div>
                  </div>

                  {busyMsg && (
                    <div className="mt-2.5 text-[11px] font-semibold text-[#6B2CF5]">{busyMsg}</div>
                  )}

                  {clip.project && (
                    <div
                      className="mt-3 pt-3 border-t border-[#F0EAE2] flex flex-wrap items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[11px] font-medium text-[#6E675F]">
                        {clip.project.segments.length} segments •{' '}
                        {clip.project.segments.reduce((n, s) => n + s.words.length, 0)} Tanglish words •{' '}
                        {clip.project.style.presetName}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busyMsg) || isBatchRunning}
                          onClick={() => produceSingleClip(activeSession, clip)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#D5C9BC] bg-[#FAF6F0] px-3 py-1 text-[11px] font-bold text-[#121114] hover:border-[#6B2CF5] hover:text-[#6B2CF5] disabled:opacity-40 transition"
                          title="Re-edit this clip using current framing, language, template & speed settings"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Re-Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenInStudio(clip.project!)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#D5C9BC] bg-white px-3 py-1 text-[11px] font-bold text-[#121114] hover:border-[#6B2CF5]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open in Studio Editor
                        </button>

                        {clip.outputUrl ? (
                          <a
                            href={clip.outputUrl}
                            download
                            className="inline-flex items-center gap-1 rounded-full bg-[#D4F458] px-3 py-1 text-[11px] font-extrabold text-[#121114]"
                          >
                            <Download className="h-3 w-3" />
                            Download MP4
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busyMsg)}
                            onClick={() => renderAndSaveClipMp4(activeSession, clip)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#121114] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#6B2CF5] disabled:opacity-40"
                          >
                            <Download className="h-3 w-3" />
                            Render & Save MP4
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {clip.exportedFilePath && (
                    <div className="mt-2 text-[10px] font-medium text-[#6E675F] truncate">
                      Saved on disk: <span className="text-[#121114]">{clip.exportedFilePath}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Manual Crop / Split / Trim / Cut Timeline Bar for Selected Ready Clip */}
        {activeProject && selectedClip && (
          <div className="border-t border-[#E5DDD3] bg-[#FAF6F0] p-3 shrink-0">
            <ManualTimelineEditor
              project={activeProject}
              selectedSegment={selectedSegment}
              playerRef={playerRef}
              canUndo={activeClipHistory.undo.length > 0}
              canRedo={activeClipHistory.redo.length > 0}
              onUndo={() => handleUndoClip(selectedClip.id)}
              onRedo={() => handleRedoClip(selectedClip.id)}
              onSelectSegment={(seg) => {
                setSelectedSegId(seg.id);
                if (playerRef.current) {
                  playerRef.current.seekTo(Math.round(seg.startSec * activeProject.fps));
                }
              }}
              onChangeProject={(updatedProj) =>
                commitClipProjectEdit(selectedClip.id, updatedProj)
              }
              onToggleMotion={(seg) => {
                const phrase = seg.words.slice(0, 3).map((w) => w.text).join(' ') || 'Highlight';
                const nextSegs = activeProject.segments.map((s) =>
                  s.id === seg.id
                    ? s.type === 'a_roll'
                      ? {
                          ...s,
                          type: 'motion_highlight' as const,
                          runtimeMotion: s.runtimeMotion || {
                            mode: 'split_pip' as const,
                            label: phrase,
                            bgColor: activeProject.style.cardBgColor || '#F7F1EB',
                            css: `@keyframes popIn { 0% { opacity:0; transform: scale(0.86); } 100% { opacity:1; transform: scale(1); } } .h { font-family:'Montserrat',sans-serif; font-weight:900; font-size:70px; color:#121114; text-align:center; padding:32px; animation: popIn 0.5s ease-out both; }`,
                            html: `<div class="h">${phrase}</div>`,
                          },
                        }
                      : { ...s, type: 'a_roll' as const, transitionIn: 'none' as const }
                    : s
                );
                commitClipProjectEdit(selectedClip.id, { ...activeProject, segments: nextSegs });
              }}
            />
          </div>
        )}
      </main>

      {/* RIGHT PANEL: Live 9:16 Player + Quick Template Mix Switcher */}
      <aside className="w-96 shrink-0 bg-[#FAF6F0] p-4 flex flex-col overflow-y-auto space-y-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#121114]">
            <Layers className="h-4 w-4 text-[#6B2CF5]" />
            Live Reel Preview
          </span>
          {selectedClip && activeSession && (
            <div className="flex items-center gap-2">
              {selectedClip.project && (
                <button
                  type="button"
                  disabled={Boolean(busyClipIds[selectedClip.id]) || isBatchRunning}
                  onClick={() => produceSingleClip(activeSession, selectedClip)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#D5C9BC] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5] hover:text-[#6B2CF5] disabled:opacity-40 transition"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  Re-Edit
                </button>
              )}
              <span className="text-[11px] font-bold text-[#6B2CF5]">
                Clip #{selectedClip.index}
              </span>
            </div>
          )}
        </div>

        <div className="mx-auto w-[250px] aspect-[9/16] rounded-[26px] border-4 border-[#121114] bg-[#0A0A0C] overflow-hidden shadow-xl flex items-center justify-center">
          {activeProject ? (
            <Player
              ref={playerRef}
              component={ReelComposition as unknown as React.FC<Record<string, unknown>>}
              inputProps={{ project: activeProject, showSafeZone: false }}
              durationInFrames={Math.max(30, Math.round(activeProject.durationSec * activeProject.fps))}
              compositionWidth={activeProject.width}
              compositionHeight={activeProject.height}
              fps={activeProject.fps}
              controls
              style={{ width: '100%', height: '100%' }}
            />
          ) : (
            <div className="p-6 text-center text-xs text-white/65 space-y-2">
              <Play className="h-8 w-8 mx-auto text-[#D4F458]" />
              <p>
                {selectedClip
                  ? `Click "Auto-Create Reel" on Clip #${selectedClip.index} to extract 9:16 video + Tanglish captions + motion graphics.`
                  : 'Select a Reel clip to preview it live here.'}
              </p>
            </div>
          )}
        </div>

        {activeProject && activeSession && selectedClip && (
          <AiEditPromptBar
            project={activeProject}
            sessionId={activeSession.id}
            clipId={selectedClip.id}
            compact
            onUpdated={(updatedProj) => {
              commitClipProjectEdit(selectedClip.id, updatedProj, updatedProj.style.id);
            }}
          />
        )}

        {activeProject && activeSession && selectedClip && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6E675F]">
              Instant Caption Style Switcher ({CAPTION_TEMPLATES.length})
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
              {CAPTION_TEMPLATES.map((tpl) => {
                const isActive = activeProject.style.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSwapPreviewTemplate(tpl)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition ${
                      isActive
                        ? 'border-[#6B2CF5] bg-[#6B2CF5] text-white'
                        : 'border-[#E5DDD3] bg-white text-[#121114] hover:border-[#6B2CF5]'
                    }`}
                  >
                    <div className="text-[11px] font-bold truncate">{tpl.name}</div>
                    <div className="text-[9px] opacity-75 truncate">{tpl.tag}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
