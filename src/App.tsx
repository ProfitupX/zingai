import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player, PlayerRef } from '@remotion/player';
import {
  ArrowRight,
  Check,
  Code2,
  Download,
  Eye,
  Film,
  LayoutDashboard,
  Lock,
  LogIn,
  Menu,
  Music,
  Redo2,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Undo2,
  Upload,
  UserPlus,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { AiEditPromptBar } from './components/AiEditPromptBar';
import { CapCutTimelineStudio } from './components/CapCutTimelineStudio';
import { ExportModal } from './components/ExportModal';
import { LiveAutoEditTheater } from './components/LiveAutoEditTheater';
import { RuntimeMotionInspector } from './components/RuntimeMotionInspector';
import { StudioTemplateGallery } from './components/StudioTemplateGallery';
import { UpiPaymentModal } from './components/UpiPaymentModal';
import { SavedProjectItem, SavedStyleItem, UploadPanel } from './components/UploadPanel';
import { VarenBurstIcon, VarenWordmark } from './components/VarenMotifs';
import { WordStyleEditor } from './components/WordStyleEditor';
import { applyMixStylesToWords, CAPTION_TEMPLATES, CaptionTemplate } from './types/captionTemplates';
import { StudioStylePreset } from './types/studioStyles';
import {
  deleteOverlayTrackItem,
  repackSegmentsContiguously,
  updateOverlayTrackItem,
} from './utils/timelineUtils';
import { useAuth } from './context/AuthContext';
import { apiUrl, getApiBaseUrl, parseApiJson } from './lib/apiClient';
import {
  IS_OWNER_LOCAL_MODE,
  IS_SAAS_PRODUCTION,
  MAX_RAW_VIDEO_SECONDS,
} from './lib/appMode';
import {
  getLocalVideoBlob,
  getLocalVideoObjectUrl,
  saveLocalProjectSnapshot,
  saveLocalVideoBlob,
} from './lib/localMediaStore';
import {
  analyzeVideoWithServerlessPipeline,
  extractReferenceStyleInBrowser,
} from './lib/browserAiClient';
import {
  hydrateProjectBrowserAudio,
  normalizeUploadedAudioToBlobUrl,
} from './lib/browserAudioPipeline';
import { buildStyledVectorFallback } from './lib/motionFallback';
import {
  fetchVideoUnlockForProject,
  getVideoPriceQuote,
  logReelMetadataToSupabase,
  recordBusinessUsage,
  saveStylePresetToSupabase,
} from './lib/saasService';
import { AuthPage } from './pages/AuthPage';
import { BigVideoComingSoonPage } from './pages/BigVideoComingSoonPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage, SaasRoute } from './pages/LandingPage';
import { PricingPage } from './pages/PricingPage';
const PromoMakerPage = React.lazy(() =>
  import('./pages/PromoMakerPage').then((m) => ({ default: m.PromoMakerPage }))
);
const AdminPanelPage = React.lazy(() =>
  import('./pages/AdminPanelPage').then((m) => ({ default: m.AdminPanelPage }))
);
import { SettingsPage } from './pages/SettingsPage';
import { ReelComposition } from './remotion/ReelComposition';
import {
  CaptionAnimationStyle,
  CaptionMode,
  ColorGradeProfile,
  DEFAULT_STYLE_DNA,
  OverlayTrackItem,
  ReelProject,
  StyleDNA,
  TimelineSegment,
  TransitionType,
} from './types/timeline';

type InspectorTab = 'styles' | 'words' | 'motion';

const CAPTION_ANIM_OPTIONS: Array<{ id: CaptionAnimationStyle; label: string }> = [
  { id: 'spring_pop', label: 'Spring Pop' },
  { id: 'slide_up', label: 'Slide Up' },
  { id: 'karaoke_glow', label: 'Karaoke Glow' },
  { id: 'bounce_drop', label: 'Bounce Drop' },
  { id: 'blur_reveal', label: 'Blur Reveal' },
  { id: 'type_snap', label: 'Typewriter Snap' },
  { id: 'wave_float', label: 'Wave Float' },
  { id: 'rotate_tilt', label: 'Rotate Tilt' },
  { id: 'wipe_left', label: 'Wipe Reveal' },
  { id: 'slam_zoom', label: 'Slam Impact' },
];

const RUNTIME_TRANSITION_OPTIONS: Array<{ id: TransitionType; label: string }> = [
  { id: 'none', label: 'Hard Cut (None)' },
  { id: 'whip_pan_blur', label: 'Whip Pan Blur' },
  { id: 'film_burn_sweep', label: 'Film Burn Sweep' },
  { id: 'chromatic_shift', label: 'RGB Chromatic Shift' },
  { id: 'iris_wipe', label: 'Iris Circle Wipe' },
  { id: 'shutter_blink', label: 'Camera Shutter Blink' },
  { id: 'zoom_burst', label: 'Zoom Burst' },
  { id: 'whip_zoom', label: 'Whip Zoom' },
  { id: 'flash_cut', label: 'Flash White Cut' },
  { id: 'light_sweep', label: 'Light Sweep' },
  { id: 'accent_wipe', label: 'Accent Swipe' },
  { id: 'slide_up_card', label: 'Slide Up' },
  { id: 'glitch_cut', label: 'Digital Glitch Cut' },
];

const COLOR_GRADE_OPTIONS: Array<{ id: ColorGradeProfile; label: string }> = [
  { id: 'neutral', label: 'Natural (Neutral)' },
  { id: 'warm_film', label: 'Warm Film' },
  { id: 'teal_orange', label: 'Teal & Orange Cinema' },
  { id: 'vibrant_pop', label: 'Vibrant Pop' },
  { id: 'high_contrast', label: 'High Contrast Crisp' },
  { id: 'moody_dark', label: 'Moody Dark' },
  { id: 'neon_cyber', label: 'Neon Cyber' },
];

const HASH_TO_ROUTE: Record<string, SaasRoute> = {
  '': 'home',
  '#/': 'home',
  '#/pricing': 'pricing',
  '#/login': 'login',
  '#/signup': 'signup',
  '#/forgot-password': 'forgot_password',
  '#/dashboard': 'dashboard',
  '#/studio': 'studio',
  '#/big-video': 'big_video',
  '#/settings': 'settings',
  '#/promo-maker': 'promo_maker',
  '#/admin': 'admin',
};

const ROUTE_TO_HASH: Record<SaasRoute, string> = {
  home: '#/',
  pricing: '#/pricing',
  login: '#/login',
  signup: '#/signup',
  forgot_password: '#/forgot-password',
  dashboard: '#/dashboard',
  studio: '#/studio',
  big_video: '#/big-video',
  settings: '#/settings',
  promo_maker: '#/promo-maker',
  admin: '#/admin',
};

function createDemoProject(style: StyleDNA, languageId: string): ReelProject {
  return {
    id: 'demo-runtime-reel',
    title: 'Runtime Editorial Demo',
    videoUrl: '',
    sourceVideoPath: '',
    fps: 30,
    width: 1080,
    height: 1920,
    durationSec: 6,
    sourceDurationSec: 6,
    languageId,
    captionMode: 'spoken_romanized',
    style: {
      ...style,
      referenceClone: style.referenceClone || {
        enabled: true,
        allowedWordStyles: [
          'regular',
          'bold',
          'highlight_box',
          'lime_sticker',
          'serif_italic',
          'underline',
          'script',
          'pink_glow',
        ],
      },
    },
    rawMaterialsPlan:
      '2 short (2s-3s) runtime AI motion highlights + reference-cloned kinetic mixed typography.',
    segments: [
      {
        id: 'demo_1',
        type: 'motion_highlight',
        startSec: 0,
        endSec: 2.5,
        sourceStartSec: 0,
        sourceEndSec: 2.5,
        transitionIn: 'none',
        words: [],
        runtimeMotion: {
          mode: 'fullscreen',
          label: 'Viral Caption Hook',
          bgColor: '#F7F1EB',
          css: `
            @keyframes popUp { 0% { opacity:0; transform: translateY(40px) scale(0.88); } 100% { opacity:1; transform: translateY(0) scale(1); } }
            @keyframes drawStroke { 0% { stroke-dashoffset: 520; } 100% { stroke-dashoffset: 0; } }
            .wrap { display:flex; flex-direction:column; align-items:center; gap:26px; padding:60px; }
            .pill { background:#D4F458; color:#121114; font-family:'Inter',sans-serif; font-weight:800; font-size:26px; padding:12px 28px; border-radius:999px; letter-spacing:0.06em; animation: popUp 0.5s ease-out both; }
            .h1 { font-family:'Montserrat',sans-serif; font-weight:900; font-size:90px; line-height:0.95; color:#121114; text-align:center; letter-spacing:-0.04em; animation: popUp 0.6s 0.12s ease-out both; }
            .serif { font-family:'Playfair Display',serif; font-style:italic; color:#6B2CF5; }
            .draw { stroke-dasharray:520; animation: drawStroke 1.1s 0.15s ease-out both; }
          `,
          html: `
            <div class="wrap">
              <div class="pill">✦ REFERENCE STYLE CLONED</div>
              <svg width="210" height="210" viewBox="0 0 200 200">
                <circle class="draw" cx="100" cy="100" r="76" fill="none" stroke="#6B2CF5" stroke-width="10"/>
                <path class="draw" d="M60 105 C80 65, 120 65, 140 105 C120 145, 80 145, 60 105 Z" fill="none" stroke="#FA4CA5" stroke-width="8"/>
                <circle cx="100" cy="105" r="14" fill="#121114"/>
              </svg>
              <div class="h1">WEAR WHAT FEELS <span class="serif">right.</span></div>
            </div>
          `,
        },
      },
      {
        id: 'demo_2',
        type: 'motion_highlight',
        startSec: 2.5,
        endSec: 6.0,
        sourceStartSec: 2.5,
        sourceEndSec: 6.0,
        transitionIn: 'none',
        words: [
          { id: 'dw1', text: '100%', startSec: 2.55, endSec: 2.9, style: 'lime_sticker' },
          { id: 'dw2', text: 'code-based', startSec: 2.9, endSec: 3.3, style: 'bold' },
          { id: 'dw3', text: 'captions', startSec: 3.3, endSec: 3.65, style: 'highlight_box' },
          { id: 'dw4', text: 'with', startSec: 3.65, endSec: 3.9, style: 'regular' },
          { id: 'dw5', text: 'real', startSec: 3.9, endSec: 4.2, style: 'serif_italic' },
          { id: 'dw6', text: 'mixed', startSec: 4.2, endSec: 4.55, style: 'underline' },
          { id: 'dw7', text: 'kinetic', startSec: 4.55, endSec: 4.9, style: 'script' },
          { id: 'dw8', text: 'styles', startSec: 4.9, endSec: 5.25, style: 'circle_sketch' },
          { id: 'dw9', text: 'ready', startSec: 5.25, endSec: 5.6, style: 'pink_glow' },
          { id: 'dw10', text: 'machan!', startSec: 5.6, endSec: 5.95, style: 'shadow_3d' },
        ],
        runtimeMotion: {
          mode: 'split_pip',
          label: 'Split PiP Runtime Motion',
          bgColor: '#6B2CF5',
          css: `
            @keyframes scaleIn { 0% { opacity:0; transform: scale(0.75); } 100% { opacity:1; transform: scale(1); } }
            .box { display:flex; flex-direction:column; align-items:center; gap:18px; animation: scaleIn 0.55s cubic-bezier(0.2,0.8,0.2,1) both; }
            .stat { font-family:'Montserrat',sans-serif; font-weight:900; font-size:170px; line-height:0.9; color:#D4F458; letter-spacing:-0.05em; }
            .sub { font-family:'Playfair Display',serif; font-style:italic; font-size:48px; color:#FFFFFF; }
          `,
          html: `
            <div class="box">
              <div class="stat">100%</div>
              <div class="sub">Split-PiP runtime motion.</div>
            </div>
          `,
        },
      },
    ],
  };
}

function readFileVideoDurationSec(file: File): Promise<number> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    const url = URL.createObjectURL(file);
    vid.onloadedmetadata = () => {
      const d = Number.isFinite(vid.duration) ? vid.duration : 0;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    vid.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    vid.src = url;
  });
}

export function App() {
  const { user, profile, loading: authLoading, setProfile } = useAuth();
  const [route, setRoute] = useState<SaasRoute>(() => {
    if (typeof window === 'undefined') return IS_OWNER_LOCAL_MODE ? 'studio' : 'home';
    return HASH_TO_ROUTE[window.location.hash] || (IS_OWNER_LOCAL_MODE ? 'studio' : 'home');
  });
  const [project, setProject] = useState<ReelProject | null>(null);
  const [undoStack, setUndoStack] = useState<ReelProject[]>([]);
  const [redoStack, setRedoStack] = useState<ReelProject[]>([]);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('styles');
  const [languageId, setLanguageId] = useState<string>('tanglish');
  const [customLanguageName, setCustomLanguageName] = useState<string>('');
  const [captionMode, setCaptionMode] = useState<CaptionMode>('spoken_romanized');
  const [selectedStyle, setSelectedStyle] = useState<StyleDNA>({ ...DEFAULT_STYLE_DNA });
  const [removeSilences, setRemoveSilences] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isReplayingAutoEdit, setIsReplayingAutoEdit] = useState(false);
  const [isExtractingStyle, setIsExtractingStyle] = useState(false);
  const [savedStyles, setSavedStyles] = useState<SavedStyleItem[]>([]);
  const [savedProjects, setSavedProjects] = useState<SavedProjectItem[]>([]);
  const [justSaved, setJustSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileStudioTab, setMobileStudioTab] = useState<'upload' | 'preview' | 'inspector'>(
    'preview'
  );
  const [isUploadingBgm, setIsUploadingBgm] = useState(false);
  const [sfxQueryDraft, setSfxQueryDraft] = useState('whoosh transition');
  const [isFetchingSfx, setIsFetchingSfx] = useState(false);
  const bgmInputRef = useRef<HTMLInputElement>(null);

  const playerRef = useRef<PlayerRef>(null);

  const refreshLocalLibrary = async () => {
    try {
      const [sRes, pRes] = await Promise.all([
        fetch(apiUrl('/api/styles')),
        fetch(apiUrl('/api/projects')),
      ]);
      if (sRes.ok) {
        const sd = await sRes.json();
        setSavedStyles(sd.styles || []);
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setSavedProjects(pd.projects || []);
      }
    } catch {
      // Ignore offline check
    }
  };

  useEffect(() => {
    refreshLocalLibrary();
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const matched = HASH_TO_ROUTE[window.location.hash] || 'home';
      setRoute(matched);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Automatically restore unlock status in SaaS mode once Admin approves a proof or wallet unlock exists
  useEffect(() => {
    if (!IS_SAAS_PRODUCTION || !user || !project?.id || project.paidUnlockToken) return;
    let active = true;
    fetchVideoUnlockForProject(user.id, project.id).then((unlock) => {
      if (!active || !unlock?.unlock_token) return;
      setProject((prev) =>
        prev && prev.id === project.id ? { ...prev, paidUnlockToken: unlock.unlock_token } : prev
      );
    });
    return () => {
      active = false;
    };
  }, [user?.id, project?.id, project?.paidUnlockToken, route]);

  const switchPage = (next: SaasRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.location.hash = ROUTE_TO_HASH[next];
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenClipInStudio = async (clipProject: ReelProject) => {
    let hydrated = clipProject;
    const needsLocalVideo =
      !hydrated.videoUrl ||
      hydrated.videoUrl.startsWith('blob:') ||
      !(await fetch(apiUrl(hydrated.videoUrl), { method: 'HEAD' })
        .then((r) => r.ok)
        .catch(() => false));
    if (needsLocalVideo) {
      const localObjUrl = await getLocalVideoObjectUrl(hydrated.id);
      if (localObjUrl) hydrated = { ...hydrated, videoUrl: localObjUrl };
    }
    hydrated = hydrateProjectBrowserAudio(hydrated);
    setProject(hydrated);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedStyle(hydrated.style);
    setSelectedSegId(hydrated.segments[0]?.id || null);
    setLanguageId(hydrated.languageId);
    setCaptionMode(hydrated.captionMode);
    switchPage('studio');
  };

  const commitProjectEdit = (nextProj: ReelProject) => {
    if (project) {
      setUndoStack((prev) => [...prev, project].slice(-30));
      setRedoStack([]);
    }
    setProject(nextProj);
    setSelectedStyle(nextProj.style);
  };

  const handleUndo = () => {
    if (!project || undoStack.length === 0) return;
    const prevProj = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, project].slice(-30));
    setProject(prevProj);
    setSelectedStyle(prevProj.style);
  };

  const handleRedo = () => {
    if (!project || redoStack.length === 0) return;
    const nextProj = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, project].slice(-30));
    setProject(nextProj);
    setSelectedStyle(nextProj.style);
  };

  useEffect(() => {
    if (route !== 'studio') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const selectedSegment = useMemo(() => {
    if (!project) return null;
    return project.segments.find((s) => s.id === selectedSegId) || project.segments[0] || null;
  }, [project, selectedSegId]);

  const selectedOverlay = useMemo(() => {
    if (!project || !selectedOverlayId) return null;
    return (project.overlayItems || []).find((o) => o.id === selectedOverlayId) || null;
  }, [project, selectedOverlayId]);

  const handleSelectStyle = (newStyle: StyleDNA) => {
    setSelectedStyle(newStyle);
    if (project) {
      commitProjectEdit({ ...project, style: { ...newStyle } });
    }
  };

  const handleApplyStudioStyle = (preset: StudioStylePreset) => {
    const nextStyle: StyleDNA = {
      ...selectedStyle,
      ...preset.stylePatch,
      id: preset.id,
      presetName: preset.name,
      referenceClone: undefined,
    };
    setSelectedStyle(nextStyle);
    if (!project) return;

    const templateMap: Record<string, string> = {
      red_grid_editorial: 'crimson_agency',
      cream_serif_split: 'afterglow_editorial',
      neon_cyber_pulse: 'hormozi_slam',
      bold_punch_creator: 'viral_mix_master',
      obsidian_cinema_flow: 'afterglow_editorial',
      tech_3d_analytics: 'viral_mix_master',
    };
    const recipe =
      CAPTION_TEMPLATES.find((t) => t.id === (templateMap[preset.id] || 'crimson_agency')) ||
      CAPTION_TEMPLATES[0];

    commitProjectEdit({
      ...project,
      style: nextStyle,
      segments: project.segments.map((seg) => ({
        ...seg,
        captionAnimation: nextStyle.captionAnimation,
        runtimeEffect: nextStyle.runtimeEffectRecipe,
        words: applyMixStylesToWords(seg.words, recipe),
        runtimeMotion: seg.runtimeMotion
          ? {
              ...seg.runtimeMotion,
              bgColor: nextStyle.cardBgColor,
              aiScene: seg.runtimeMotion.aiScene
                ? {
                    ...seg.runtimeMotion.aiScene,
                    bgColor: nextStyle.cardBgColor || seg.runtimeMotion.aiScene.bgColor || '#F3F2EE',
                    accentColor: nextStyle.primaryAccent || seg.runtimeMotion.aiScene.accentColor || '#D90429',
                    secondaryAccent:
                      nextStyle.secondaryAccent ||
                      seg.runtimeMotion.aiScene.secondaryAccent ||
                      '#BFFF0A',
                    bgStyle:
                      nextStyle.cardBgColor.toUpperCase() === '#F3F2EE' ||
                      nextStyle.cardBgColor.toUpperCase() === '#EFECE6'
                        ? 'editorial_grid'
                        : 'radial_glow',
                    headlineStyle:
                      preset.id === 'red_grid_editorial'
                        ? 'red_marker'
                        : preset.id === 'cream_serif_split' || preset.id === 'obsidian_cinema_flow'
                          ? 'serif_italic'
                          : 'sans_bold',
                  }
                : undefined,
            }
          : undefined,
      })),
    });
  };

  const handleApplyCaptionTemplate = (tpl: CaptionTemplate) => {
    const nextStyle: StyleDNA = {
      ...selectedStyle,
      ...tpl.patch,
    };
    setSelectedStyle(nextStyle);
    if (!project) return;
    commitProjectEdit({
      ...project,
      style: nextStyle,
      segments: project.segments.map((seg) => ({
        ...seg,
        captionAnimation: tpl.patch.captionAnimation || seg.captionAnimation,
        words: applyMixStylesToWords(seg.words, tpl),
      })),
    });
  };

  const handleChangeGlobalAnimation = (anim: CaptionAnimationStyle) => {
    const nextStyle = { ...selectedStyle, captionAnimation: anim };
    setSelectedStyle(nextStyle);
    if (project) {
      commitProjectEdit({
        ...project,
        style: nextStyle,
        segments: project.segments.map((s) => ({ ...s, captionAnimation: anim })),
      });
    }
  };

  const handleUploadReferenceStyle = async (file: File) => {
    setIsExtractingStyle(true);
    setErrorMsg(null);
    try {
      const useBrowserExtract = !IS_OWNER_LOCAL_MODE && !getApiBaseUrl();
      let extractedStyle: StyleDNA;
      if (useBrowserExtract) {
        extractedStyle = await extractReferenceStyleInBrowser(file);
      } else {
        const formData = new FormData();
        formData.append('referenceVideo', file);
        const res = await fetch(apiUrl('/api/style/extract'), {
          method: 'POST',
          body: formData,
        });
        const data = await parseApiJson<{ style: StyleDNA }>(res, 'Failed to extract reference style');
        extractedStyle = data.style;
      }
      handleSelectStyle(extractedStyle);
      setInspectorTab('words');
      if (user) {
        await saveStylePresetToSupabase(user.id, extractedStyle);
        if (profile) {
          const usage = await recordBusinessUsage({
            userId: user.id,
            currentProfile: profile,
            eventType: 'style_cloned',
            creditsDelta: 0,
            description: `Cloned style DNA: ${extractedStyle.presetName}`,
          });
          if (usage.profile) setProfile(usage.profile);
        }
      }
      refreshLocalLibrary();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reference extraction failed');
    } finally {
      setIsExtractingStyle(false);
    }
  };

  const handleUploadFile = async (file: File) => {
    setErrorMsg(null);

    if (IS_SAAS_PRODUCTION) {
      const rawSec = await readFileVideoDurationSec(file);
      if (rawSec > MAX_RAW_VIDEO_SECONDS + 0.5) {
        setErrorMsg(
          `Your raw video is ${rawSec.toFixed(
            1
          )}s. SaaS upload limit is ${MAX_RAW_VIDEO_SECONDS} seconds max — please trim your raw clip under 60s.`
        );
        return;
      }
    }

    setIsAnalyzing(true);
    setMobileStudioTab('preview');
    try {
      const useBrowserPipeline = !IS_OWNER_LOCAL_MODE && !getApiBaseUrl();
      let generatedProject: ReelProject;

      if (useBrowserPipeline) {
        generatedProject = await analyzeVideoWithServerlessPipeline({
          file,
          languageId,
          customLanguageName: customLanguageName.trim() || undefined,
          captionMode,
          editingStyleId: 'reference_clone',
          style: selectedStyle,
          removeSilences,
        });
      } else {
        const formData = new FormData();
        formData.append('video', file);
        formData.append('languageId', languageId);
        if (customLanguageName.trim()) {
          formData.append('customLanguageName', customLanguageName.trim());
        }
        formData.append('captionMode', captionMode);
        formData.append('editingStyleId', 'reference_clone');
        formData.append('styleJson', JSON.stringify(selectedStyle));
        formData.append('removeSilences', String(removeSilences));

        const res = await fetch(apiUrl('/api/analyze'), {
          method: 'POST',
          body: formData,
        });
        const data = await parseApiJson<{ project: ReelProject }>(res, 'Video analysis failed');
        generatedProject = data.project;
      }

      setProject(generatedProject);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedSegId(generatedProject.segments[0]?.id ?? null);
      setInspectorTab('words');
      setMobileStudioTab('preview');

      // Store uploaded raw video & project locally on user's laptop/mobile IndexedDB
      await saveLocalVideoBlob(generatedProject.id, file, file.name);
      saveLocalProjectSnapshot(generatedProject);

      // Log project creation (₹0 deducted until user unlocks final MP4 download via UPI / Wallet)
      if (user) {
        await logReelMetadataToSupabase(user.id, generatedProject, 'ready');
        if (profile) {
          const quote = getVideoPriceQuote(
            generatedProject.sourceDurationSec || generatedProject.durationSec
          );
          const usage = await recordBusinessUsage({
            userId: user.id,
            currentProfile: profile,
            eventType: 'reel_generated',
            creditsDelta: 0,
            description: `Preview ready: ${generatedProject.title} (${quote.rangeLabel} • ₹${quote.priceInr} to download)`,
            incrementReels: true,
          });
          if (usage.profile) setProfile(usage.profile);
        }
      }

      refreshLocalLibrary();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReanalyze = async () => {
    if (!project || (!project.sourceVideoPath && !project.videoUrl)) return;
    setIsAnalyzing(true);
    setMobileStudioTab('preview');
    setErrorMsg(null);
    try {
      const useBrowserPipeline = (!IS_OWNER_LOCAL_MODE && !getApiBaseUrl()) || !project.sourceVideoPath;
      let updatedProject: ReelProject;

      if (useBrowserPipeline) {
        let rawBlob = await getLocalVideoBlob(project.id);
        if (!rawBlob && project.videoUrl) {
          const r = await fetch(project.videoUrl.startsWith('/') ? apiUrl(project.videoUrl) : project.videoUrl);
          if (r.ok) rawBlob = await r.blob();
        }
        if (!rawBlob) {
          throw new Error('Raw video is no longer cached in browser storage. Please re-upload the clip.');
        }
        updatedProject = await analyzeVideoWithServerlessPipeline({
          file: rawBlob,
          projectId: project.id,
          title: project.title,
          languageId,
          customLanguageName: customLanguageName.trim() || undefined,
          captionMode,
          editingStyleId: 'reference_clone',
          style: selectedStyle,
          removeSilences,
        });
        updatedProject = {
          ...updatedProject,
          paidUnlockToken: project.paidUnlockToken,
        };
      } else {
        const res = await fetch(apiUrl('/api/reanalyze'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceVideoPath: project.sourceVideoPath,
            videoUrl: project.videoUrl,
            title: project.title,
            languageId,
            customLanguageName: customLanguageName.trim() || undefined,
            captionMode,
            editingStyleId: 'reference_clone',
            style: selectedStyle,
            removeSilences,
          }),
        });
        const data = await parseApiJson<{ project: ReelProject }>(res, 'Re-analysis failed');
        updatedProject = {
          ...data.project,
          paidUnlockToken: project.paidUnlockToken,
        };
      }

      setProject(updatedProject);
      saveLocalProjectSnapshot(updatedProject);
      setSelectedSegId(updatedProject.segments[0]?.id ?? null);
      refreshLocalLibrary();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Re-analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRequestDownloadOrExport = () => {
    if (!project) return;
    if (IS_OWNER_LOCAL_MODE || Boolean(project.paidUnlockToken)) {
      setShowExportModal(true);
    } else {
      setShowUpiModal(true);
    }
  };

  const handleSaveProject = async () => {
    if (!project) return;
    saveLocalProjectSnapshot(project);
    try {
      const res = await fetch(apiUrl('/api/projects'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project }),
      });
      if (user) {
        await logReelMetadataToSupabase(user.id, project, 'ready');
      }
      if (res.ok) {
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1800);
        refreshLocalLibrary();
      }
    } catch {
      // ignore
    }
  };

  const handleLoadSavedProject = async (id: string) => {
    try {
      const res = await fetch(apiUrl(`/api/projects/${id}`));
      const data = await res.json();
      if (res.ok && data.project) {
        setProject(data.project);
        setSelectedStyle(data.project.style);
        setLanguageId(data.project.languageId || 'tanglish');
        setSelectedSegId(data.project.segments[0]?.id ?? null);
        setMobileStudioTab('preview');
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteSavedStyle = async (id: string) => {
    await fetch(apiUrl(`/api/styles/${id}`), { method: 'DELETE' });
    refreshLocalLibrary();
  };

  const handleDeleteSavedProject = async (id: string) => {
    await fetch(apiUrl(`/api/projects/${id}`), { method: 'DELETE' });
    refreshLocalLibrary();
  };

  const handleLoadDemo = () => {
    const demo = createDemoProject(selectedStyle, languageId);
    setProject(demo);
    setSelectedSegId(demo.segments[0].id);
    setMobileStudioTab('preview');
    setErrorMsg(null);
  };

  const updateSegment = (updated: TimelineSegment) => {
    if (!project) return;
    commitProjectEdit({
      ...project,
      segments: project.segments.map((s) => (s.id === updated.id ? updated : s)),
    });
  };

  const handleUploadBgmFile = async (file: File) => {
    if (!project) return;
    setIsUploadingBgm(true);
    setErrorMsg(null);
    try {
      let bgmUrl: string | undefined;
      if (!IS_OWNER_LOCAL_MODE && !getApiBaseUrl()) {
        bgmUrl = await normalizeUploadedAudioToBlobUrl(file, 45);
      } else {
        const formData = new FormData();
        formData.append('audioFile', file);
        const res = await fetch(apiUrl('/api/bgm/upload'), { method: 'POST', body: formData });
        const data = await parseApiJson<{ bgmUrl?: string }>(res, 'BGM upload failed');
        bgmUrl = data.bgmUrl;
      }
      if (!bgmUrl) {
        throw new Error('BGM upload failed');
      }
      commitProjectEdit({
        ...project,
        customBgmUrl: bgmUrl,
        style: { ...project.style, bgmEnabled: true },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Song upload failed');
    } finally {
      setIsUploadingBgm(false);
    }
  };

  const handleFetchSegmentSfx = async (seg: TimelineSegment, query: string) => {
    const q = query.trim() || 'whoosh transition';
    setIsFetchingSfx(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        apiUrl(`/api/sfx?q=${encodeURIComponent(q)}&seed=${encodeURIComponent(seg.id + '-' + Date.now())}`)
      );
      const data = await parseApiJson<{ sfxUrl?: string }>(res, 'Open-source SFX lookup failed');
      if (!data.sfxUrl) throw new Error('No open-source SFX found');
      updateSegment({
        ...seg,
        customSfxUrl: data.sfxUrl,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Open-source SFX lookup failed');
    } finally {
      setIsFetchingSfx(false);
    }
  };

  const toggleSegmentType = (seg: TimelineSegment) => {
    if (seg.type === 'a_roll') {
      const phrase = seg.words.slice(0, 3).map((w) => w.text).join(' ') || 'Highlight';
      updateSegment({
        ...seg,
        type: 'motion_highlight',
        transitionIn: 'none',
        runtimeMotion:
          seg.runtimeMotion ||
          buildStyledVectorFallback({
            label: phrase,
            spokenText: seg.words.map((w) => w.text).join(' '),
            mode: selectedStyle.layoutMode === 'fullscreen_aroll' ? 'fullscreen' : 'split_pip',
            style: selectedStyle,
          }),
      });
      setInspectorTab('motion');
    } else {
      updateSegment({
        ...seg,
        type: 'a_roll',
        transitionIn: 'none',
      });
      setInspectorTab('words');
    }
  };

  const seekToSegment = (seg: TimelineSegment) => {
    setSelectedSegId(seg.id);
    if (seg.type === 'motion_highlight') {
      setInspectorTab('motion');
    } else if (inspectorTab === 'motion') {
      setInspectorTab('words');
    }
    if (playerRef.current && project) {
      playerRef.current.seekTo(Math.round(seg.startSec * project.fps));
    }
  };

  const durationInFrames = project
    ? Math.max(30, Math.round(project.durationSec * project.fps))
    : 120;

  return (
    <div
      className={`flex flex-col bg-[#F4F2FF] text-[#17143A] ${
        route === 'studio' ? 'min-h-screen lg:h-screen lg:overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Floating VAREN Capsule Navigation Bar */}
      <div
        className={`${
          route === 'studio'
            ? 'sticky top-0 z-40 bg-[#4335E0] border-b-2 border-[#17143A] px-3 sm:px-5 py-2.5'
            : 'fixed top-3 inset-x-0 z-40 px-3 sm:px-6 pointer-events-none'
        }`}
      >
        <header
          className={`${
            route === 'studio'
              ? 'flex items-center justify-between gap-2'
              : 'pointer-events-auto mx-auto max-w-6xl rounded-full border border-white/25 bg-[#4335E0]/95 backdrop-blur-md px-4 sm:px-5 py-2.5 shadow-[0_10px_30px_rgba(23,20,58,0.28)] flex items-center justify-between gap-2'
          }`}
        >
          <div className="flex items-center gap-3">
            <VarenWordmark light onClick={() => switchPage('home')} />

            {/* Desktop SaaS Navigation */}
            <nav className="hidden lg:flex items-center rounded-full border border-white/20 bg-[#17143A]/25 p-1 gap-0.5 ml-2">
              <button
                type="button"
                onClick={() => switchPage('home')}
                className={`rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                  route === 'home'
                    ? 'bg-[#BFFF0A] text-[#17143A]'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => switchPage('studio')}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                  route === 'studio'
                    ? 'bg-[#BFFF0A] text-[#17143A]'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Shorts Studio
              </button>
              <button
                type="button"
                onClick={() => switchPage('pricing')}
                className={`rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                  route === 'pricing'
                    ? 'bg-[#BFFF0A] text-[#17143A]'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => switchPage('big_video')}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                  route === 'big_video'
                    ? 'bg-[#BFFF0A] text-[#17143A]'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                Big Video
                <span className="rounded-full bg-[#FF7BCA] px-1.5 py-0 text-[9px] font-black text-[#17143A]">
                  SOON
                </span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => switchPage('dashboard')}
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                    route === 'dashboard'
                      ? 'bg-[#BFFF0A] text-[#17143A]'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  Dashboard
                </button>
              )}
              {IS_OWNER_LOCAL_MODE && (
                <>
                  <button
                    type="button"
                    onClick={() => switchPage('promo_maker')}
                    className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                      route === 'promo_maker'
                        ? 'bg-[#FF7BCA] text-[#17143A]'
                        : 'text-[#FF7BCA] hover:text-white'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Promo Maker
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPage('admin')}
                    className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                      route === 'admin'
                        ? 'bg-[#BFFF0A] text-[#17143A]'
                        : 'text-[#BFFF0A] hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin
                  </button>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop Studio Tools */}
            {route === 'studio' && project && (
              <div className="hidden md:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  title="Undo (Ctrl+Z)"
                  className="inline-flex items-center justify-center rounded-full border border-white/25 bg-white/10 p-1.5 text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  title="Redo (Ctrl+Y)"
                  className="inline-flex items-center justify-center rounded-full border border-white/25 bg-white/10 p-1.5 text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                >
                  {justSaved ? (
                    <Check className="h-3.5 w-3.5 text-[#BFFF0A]" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {justSaved ? 'Saved' : 'Save'}
                </button>
              </div>
            )}

            {route === 'studio' && project && (project.sourceVideoPath || project.videoUrl) && (
              <button
                type="button"
                onClick={handleReanalyze}
                disabled={isAnalyzing}
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                <span className="hidden xl:inline">Regenerate</span>
              </button>
            )}

            {route === 'studio' && (
              <>
                {IS_OWNER_LOCAL_MODE && (
                  <button
                    type="button"
                    onClick={() => switchPage('promo_maker')}
                    title="Open ZingAI Owner Marketing Reel Maker"
                    className="hidden xl:inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#FF7BCA] px-2.5 py-1 text-[10px] font-black text-[#17143A] hover:bg-[#ff96d5] transition cursor-pointer"
                  >
                    OWNER LOCAL → Promo Maker
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSafeZone((v) => !v)}
                  className={`hidden sm:inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    showSafeZone
                      ? 'border-[#17143A] bg-[#7FE3FF] text-[#17143A]'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Safe Zone</span>
                </button>

                <button
                  type="button"
                  disabled={!project}
                  onClick={handleRequestDownloadOrExport}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-1.5 text-xs font-black text-[#17143A] shadow-[2px_2px_0px_#17143A] hover:bg-[#d2ff4d] disabled:opacity-40 transition cursor-pointer"
                >
                  {project && !IS_OWNER_LOCAL_MODE && !project.paidUnlockToken ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {project && !IS_OWNER_LOCAL_MODE && !project.paidUnlockToken
                      ? 'Export HD MP4'
                      : 'Download MP4'}
                  </span>
                </button>
              </>
            )}

            {/* Wallet / Account Pill */}
            {user ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => switchPage('pricing')}
                  className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1.5 text-[11px] font-black text-[#17143A] cursor-pointer"
                  title="Creator Wallet Balance"
                >
                  <Wallet className="h-3 w-3" />
                  ₹{profile?.credits_balance ?? 0}
                </button>
                <button
                  type="button"
                  onClick={() => switchPage('settings')}
                  className={`hidden sm:inline-flex items-center justify-center rounded-full border p-1.5 transition cursor-pointer ${
                    route === 'settings'
                      ? 'border-[#17143A] bg-[#FF7BCA] text-[#17143A]'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  }`}
                  title="Account & Storage Settings"
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => switchPage('login')}
                  className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => switchPage('signup')}
                  className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-1.5 text-xs font-black text-[#17143A] hover:bg-[#d2ff4d] cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Sign Up
                </button>
              </div>
            )}

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center rounded-full border border-white/30 bg-[#17143A] p-2 text-[#BFFF0A] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="pointer-events-auto lg:hidden mt-2 mx-auto max-w-6xl rounded-3xl border-2 border-[#17143A] bg-[#17143A] p-4 text-white shadow-[6px_6px_0px_#BFFF0A] space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'home', label: 'Home' },
                  { id: 'studio', label: 'Shorts Studio' },
                  { id: 'pricing', label: 'Pricing' },
                  { id: 'big_video', label: 'Big Video (Soon)' },
                  ...(user
                    ? [
                        { id: 'dashboard', label: 'Dashboard' },
                        { id: 'settings', label: 'Settings' },
                      ]
                    : []),
                  ...(IS_OWNER_LOCAL_MODE
                    ? [
                        { id: 'promo_maker', label: 'ZingAI Promo Maker' },
                        { id: 'admin', label: 'Owner Admin Panel' },
                      ]
                    : []),
                ] as { id: SaasRoute; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchPage(item.id)}
                  className={`rounded-2xl px-3.5 py-2.5 text-left text-xs font-extrabold transition cursor-pointer ${
                    route === item.id
                      ? 'bg-[#BFFF0A] text-[#17143A]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {!user && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/15">
                <button
                  type="button"
                  onClick={() => switchPage('login')}
                  className="rounded-full border border-white/30 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => switchPage('signup')}
                  className="rounded-full bg-[#BFFF0A] py-2 text-xs font-black text-[#17143A] cursor-pointer"
                >
                  Sign Up Free
                </button>
              </div>
            )}

            {route === 'studio' && project && (
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="rounded-full bg-white/10 py-1.5 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                >
                  Undo
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="rounded-full bg-white/10 py-1.5 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                >
                  Redo
                </button>
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="rounded-full bg-[#7FE3FF] py-1.5 text-[11px] font-black text-[#17143A] cursor-pointer"
                >
                  Save Reel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {route === 'home' ? (
        <LandingPage isSignedIn={Boolean(user)} onNavigate={switchPage} />
      ) : route === 'pricing' ? (
        <PricingPage onNavigate={switchPage} />
      ) : route === 'login' || route === 'signup' || route === 'forgot_password' ? (
        <AuthPage
          mode={route}
          onNavigate={switchPage}
          onSuccess={() => switchPage('dashboard')}
        />
      ) : route === 'dashboard' ? (
        <DashboardPage
          onNavigate={switchPage}
          onOpenProjectInStudio={handleOpenClipInStudio}
          onApplyPresetInStudio={(s) =>
            handleSelectStyle({
              ...s,
              referenceClone: s.referenceClone || {
                enabled: true,
                allowedWordStyles: ['regular', 'bold', 'highlight_box', 'serif_italic'],
              },
            })
          }
        />
      ) : route === 'big_video' ? (
        <BigVideoComingSoonPage onNavigate={switchPage} />
      ) : route === 'promo_maker' ? (
        IS_OWNER_LOCAL_MODE ? (
          <React.Suspense fallback={null}>
            <PromoMakerPage currentStudioProject={project} />
          </React.Suspense>
        ) : (
          <LandingPage isSignedIn={Boolean(user)} onNavigate={switchPage} />
        )
      ) : route === 'admin' ? (
        IS_OWNER_LOCAL_MODE ? (
          <React.Suspense fallback={null}>
            <AdminPanelPage onNavigate={switchPage} />
          </React.Suspense>
        ) : (
          <LandingPage isSignedIn={Boolean(user)} onNavigate={switchPage} />
        )
      ) : route === 'settings' ? (
        <SettingsPage onNavigate={switchPage} />
      ) : IS_SAAS_PRODUCTION && !user && !authLoading ? (
        /* Strict Production SaaS Auth Gate: Users must log in / sign up to enter Shorts Studio */
        <AuthPage
          mode="login"
          onNavigate={switchPage}
          onSuccess={() => switchPage('studio')}
        />
      ) : (
      <div className="flex flex-1 flex-col lg:flex-row lg:overflow-hidden pb-20 lg:pb-0">
        {/* Top Mobile Quick Mode Strip (hidden on desktop) */}
        <div className="lg:hidden grid grid-cols-3 gap-1.5 border-b-2 border-[#17143A] bg-[#C9C4FF] px-3 py-2 shrink-0">
          {(
            [
              { id: 'upload', label: '1. Clip' },
              { id: 'preview', label: '2. Preview' },
              { id: 'inspector', label: '3. Style & FX' },
            ] as const
          ).map((mTab) => (
            <button
              key={mTab.id}
              type="button"
              onClick={() => setMobileStudioTab(mTab.id)}
              className={`rounded-full border border-[#17143A] py-2 text-xs font-extrabold transition cursor-pointer ${
                mobileStudioTab === mTab.id
                  ? 'bg-[#17143A] text-[#BFFF0A] shadow-[2px_2px_0px_#5546FF]'
                  : 'bg-white text-[#17143A]'
              }`}
            >
              {mTab.label}
            </button>
          ))}
        </div>

        {/* Left Sidebar */}
        <aside
          className={`${
            mobileStudioTab === 'upload' ? 'block' : 'hidden'
          } lg:block w-full lg:w-80 shrink-0 border-b-2 lg:border-b-0 lg:border-r-2 border-[#17143A] bg-[#F4F2FF] p-3.5 sm:p-4 lg:overflow-y-auto space-y-4`}
        >
          <UploadPanel
            languageId={languageId}
            onLanguageIdChange={setLanguageId}
            customLanguageName={customLanguageName}
            onCustomLanguageNameChange={setCustomLanguageName}
            captionMode={captionMode}
            onCaptionModeChange={setCaptionMode}
            selectedStyle={selectedStyle}
            onSelectStyle={handleSelectStyle}
            savedStyles={savedStyles}
            onDeleteSavedStyle={handleDeleteSavedStyle}
            savedProjects={savedProjects}
            onLoadSavedProject={handleLoadSavedProject}
            onDeleteSavedProject={handleDeleteSavedProject}
            removeSilences={removeSilences}
            onRemoveSilencesChange={setRemoveSilences}
            isAnalyzing={isAnalyzing}
            isExtractingStyle={isExtractingStyle}
            onUploadFile={handleUploadFile}
            onUploadReferenceStyle={handleUploadReferenceStyle}
          />

          {errorMsg && (
            <div className="rounded-2xl border border-[#FA4CA5] bg-[#FA4CA5]/15 p-3 text-xs font-medium text-[#121114]">
              {errorMsg}
            </div>
          )}
        </aside>

        {/* Center Stage */}
        <main
          className={`${
            mobileStudioTab === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-1 flex-col justify-between p-4 sm:p-5 lg:overflow-y-auto bg-[#F4F2FF]`}
        >
          {errorMsg && (
            <div className="mb-3 rounded-2xl border-2 border-[#17143A] bg-[#FF5A3C]/20 px-4 py-3 text-xs font-extrabold text-[#17143A] flex items-center justify-between gap-3 shrink-0">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black border border-[#17143A] cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          {isAnalyzing || isReplayingAutoEdit ? (
            <LiveAutoEditTheater
              replayProject={isReplayingAutoEdit ? project : null}
              activePresetName={selectedStyle.presetName}
              onFinishReplay={() => setIsReplayingAutoEdit(false)}
            />
          ) : !project ? (
            <div className="flex-1 flex flex-col items-center justify-center">
              <div className="relative w-full max-w-2xl rounded-[28px] overflow-hidden border-2 border-[#17143A] bg-[#5546FF] text-white p-6 sm:p-8 shadow-[6px_6px_0px_#17143A]">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
                  <VarenBurstIcon className="w-3 h-3" color="#17143A" /> 6 Signature Looks • CapCut Multi-Track NLE
                </div>
                <h2 className="mt-4 font-varen-display text-3xl sm:text-5xl uppercase leading-[0.94]">
                  PICK A{' '}
                  <span className="font-editorial-serif italic font-bold lowercase text-[#FF7BCA]">
                    signature
                  </span>{' '}
                  EDITING LOOK.
                </h2>
                <p className="mt-3 max-w-lg text-xs sm:text-sm text-white/90 leading-relaxed font-medium">
                  Start immediately with 6 curated styles (including Red Grid Editorial) or optionally clone any Reference Reel — then watch AI assemble cuts, captions, motion &amp; SFX live onto your CapCut NLE timeline.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleLoadDemo}
                    className="inline-flex items-center gap-2 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-5 py-2.5 text-xs font-black text-[#17143A] shadow-[3px_3px_0px_#17143A] hover:bg-[#d2ff4d] transition cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Preview Live Showcase
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileStudioTab('upload')}
                    className="lg:hidden inline-flex items-center gap-2 rounded-full border-2 border-white/40 bg-[#4335E0] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Pick Look or Upload Clip →
                  </button>
                  <span className="rounded-full bg-white/15 border border-white/25 px-3 py-1.5 text-[11px] font-bold text-white">
                    Max 60s Clip • 30+ Languages
                  </span>
                </div>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3 text-[#17143A]">
                  <div className="rounded-2xl border-2 border-[#17143A] bg-[#FF7BCA] p-3.5 shadow-[3px_3px_0px_#17143A]">
                    <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black uppercase">
                      Auto Trim →
                    </span>
                    <div className="mt-2 font-editorial-serif italic text-base font-bold">
                      Stutter &amp; Pause Cut
                    </div>
                  </div>
                  <div className="rounded-2xl border-2 border-[#17143A] bg-[#7FE3FF] p-3.5 shadow-[3px_3px_0px_#17143A]">
                    <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black uppercase">
                      AI + Banana + CC →
                    </span>
                    <div className="mt-2 font-editorial-serif italic text-base font-bold">
                      Motion + Visuals + Audio
                    </div>
                  </div>
                  <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] p-3.5 shadow-[3px_3px_0px_#17143A]">
                    <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black uppercase">
                      1080p HD →
                    </span>
                    <div className="mt-2 font-editorial-serif italic text-base font-bold">
                      Free Preview • Instant Export
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-1 flex-col items-center justify-center min-h-0">
                <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
                  <div className="max-w-xs sm:max-w-md rounded-full border-2 border-[#17143A] bg-white px-3.5 py-1 text-[11px] font-bold text-[#17143A] shadow-[2px_2px_0px_#17143A] truncate">
                    <span className="text-[#5546FF]">{project.title}</span> •{' '}
                    {project.durationSec.toFixed(1)}s
                  </div>
                  {IS_SAAS_PRODUCTION && !project.paidUnlockToken && (
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[11px] font-black text-[#17143A] shadow-[2px_2px_0px_#17143A]">
                      Free Live Preview
                    </span>
                  )}
                </div>

                <div
                  onContextMenu={(e) => {
                    if (IS_SAAS_PRODUCTION && !project.paidUnlockToken) e.preventDefault();
                  }}
                  className="flex-1 flex items-center justify-center w-full min-h-0 rounded-[26px] border-2 border-[#17143A] bg-[#C9C4FF]/55 p-2.5 sm:p-4 select-none"
                >
                  <div className="relative h-[50dvh] min-h-[320px] max-h-[540px] lg:h-full lg:max-h-[580px] aspect-[9/16] rounded-[24px] overflow-hidden border-[3px] border-[#17143A] shadow-[6px_6px_0px_#17143A] bg-black">
                    <Player
                      ref={playerRef}
                      component={ReelComposition as unknown as React.FC<Record<string, unknown>>}
                      inputProps={{
                        project,
                        showSafeZone,
                        mediaBaseUrl: getApiBaseUrl() || undefined,
                      }}
                      durationInFrames={durationInFrames}
                      compositionWidth={1080}
                      compositionHeight={1920}
                      fps={project.fps}
                      controls
                      loop
                      style={{
                        width: '100%',
                        height: '100%',
                      }}
                    />
                  </div>
                </div>

                {/* Mobile Quick Action Toolbar (Undo, Redo, Safe Zone, Regenerate, Save) */}
                <div className="lg:hidden mt-2.5 w-full flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-bold disabled:opacity-40 shrink-0"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Undo
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-bold disabled:opacity-40 shrink-0"
                  >
                    <Redo2 className="h-3.5 w-3.5" /> Redo
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSafeZone((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-full border border-[#17143A] px-3 py-1.5 text-[11px] font-bold shrink-0 ${
                      showSafeZone ? 'bg-[#7FE3FF]' : 'bg-white'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" /> Safe Zone
                  </button>
                  {(project.sourceVideoPath || project.videoUrl) && (
                    <button
                      type="button"
                      onClick={handleReanalyze}
                      disabled={isAnalyzing}
                      className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-bold shrink-0"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                      Regenerate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveProject}
                    className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-bold shrink-0"
                  >
                    {justSaved ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Save className="h-3.5 w-3.5" />}
                    {justSaved ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>

              {/* Manual Timeline Editor (+ Owner-only Live AI Edit Bar hidden in Production SaaS!) */}
              <div className="w-full mt-3 space-y-2.5">
                {IS_OWNER_LOCAL_MODE && (
                  <AiEditPromptBar
                    project={project}
                    onUpdated={(updatedProj) => {
                      commitProjectEdit(updatedProj);
                      setSelectedSegId(updatedProj.segments[0]?.id || null);
                    }}
                  />
                )}

                <CapCutTimelineStudio
                  project={project}
                  selectedSegment={selectedSegment}
                  selectedOverlayId={selectedOverlayId}
                  playerRef={playerRef}
                  canUndo={undoStack.length > 0}
                  canRedo={redoStack.length > 0}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onSelectSegment={(seg) => {
                    setSelectedOverlayId(null);
                    seekToSegment(seg);
                  }}
                  onSelectOverlay={(item) => {
                    setSelectedOverlayId(item.id);
                    setInspectorTab('words');
                    if (playerRef.current && project) {
                      playerRef.current.seekTo(Math.round(item.startSec * project.fps));
                    }
                  }}
                  onChangeProject={(updatedProj) => commitProjectEdit(updatedProj)}
                  onToggleMotion={toggleSegmentType}
                  onOpenTransitionInspector={(seg) => {
                    setSelectedOverlayId(null);
                    setSelectedSegId(seg.id);
                    setInspectorTab('motion');
                  }}
                  onOpenCaptionInspector={(seg) => {
                    setSelectedOverlayId(null);
                    setSelectedSegId(seg.id);
                    setInspectorTab('words');
                  }}
                  onReplayLiveAutoEdit={() => setIsReplayingAutoEdit(true)}
                />
              </div>
            </>
          )}
        </main>

        {/* Right Inspector with 3 CapCut Tabs: Looks & Mix | Words & Overlays | Clip, Speed & FX */}
        <aside
          className={`${
            mobileStudioTab === 'inspector' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-96 shrink-0 border-t-2 lg:border-t-0 lg:border-l-2 border-[#17143A] bg-white flex-col lg:overflow-hidden`}
        >
          {/* Inspector Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 border-b border-[#E5DDD3] bg-[#FAF6F0] p-2 shrink-0">
            {(
              [
                { id: 'styles', label: 'Looks & Mix' },
                { id: 'words', label: 'Words & Overlay' },
                { id: 'motion', label: 'Clip & Speed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                className={`rounded-full py-1.5 text-[10px] font-extrabold transition cursor-pointer ${
                  inspectorTab === tab.id
                    ? 'bg-[#121114] text-[#BFFF0A]'
                    : 'text-[#57524C] hover:bg-[#EDE6DC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Global Reference Placement & Audio Bar */}
            {project && (
              <div className="rounded-2xl border border-[#E5DDD3] bg-[#FAF6F0] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#121114]">
                  <Sliders className="h-3.5 w-3.5 text-[#6B2CF5]" />
                  Placement &amp; Open-Source Audio
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-[10px] text-[#57524C]">
                      <span>Vertical Y%</span>
                      <span className="font-mono font-bold">{Math.round(project.style.captionYPct)}%</span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={82}
                      value={Math.round(project.style.captionYPct)}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          style: { ...project.style, captionYPct: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[#6B2CF5]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[#57524C]">
                      <span>Words / Beat</span>
                      <span className="font-mono font-bold">{project.style.wordsPerBeat}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      value={Math.min(3, project.style.wordsPerBeat)}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          style: { ...project.style, wordsPerBeat: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[#6B2CF5]"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E5DDD3]">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#121114] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={project.style.bgmEnabled}
                        onChange={(e) =>
                          setProject({
                            ...project,
                            style: { ...project.style, bgmEnabled: e.target.checked },
                          })
                        }
                        className="h-3.5 w-3.5 accent-[#6B2CF5]"
                      />
                      <Volume2 className="h-3 w-3 text-[#6B2CF5]" />
                      {project.customBgmUrl?.includes('custom_bgm')
                        ? 'Custom Song BGM'
                        : project.customBgmUrl?.includes('ref_bgm')
                          ? 'Reference BGM'
                          : project.customBgmUrl
                            ? 'Open-Source BGM'
                            : 'BGM Audio'}
                    </label>

                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#121114] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={project.style.sfxEnabled}
                        onChange={(e) =>
                          setProject({
                            ...project,
                            style: { ...project.style, sfxEnabled: e.target.checked },
                          })
                        }
                        className="h-3.5 w-3.5 accent-[#6B2CF5]"
                      />
                      Open-Source SFX
                    </label>
                  </div>

                  {/* Custom Song / Film BGM Upload + Reference Song Quick Apply + BGM Volume */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={bgmInputRef}
                      type="file"
                      accept="audio/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) handleUploadBgmFile(e.target.files[0]);
                      }}
                    />
                    <button
                      type="button"
                      disabled={isUploadingBgm}
                      onClick={() => bgmInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#17143A] hover:bg-[#BFFF0A] transition cursor-pointer"
                    >
                      <Music className="h-3 w-3 text-[#5546FF]" />
                      <Upload className="h-2.5 w-2.5" />
                      {isUploadingBgm ? 'Loading...' : 'Replace Song / BGM'}
                    </button>

                    {(project.customBgmUrl || project.style.bgmEnabled) && (
                      <button
                        type="button"
                        onClick={() =>
                          commitProjectEdit({
                            ...project,
                            customBgmUrl: undefined,
                            style: { ...project.style, bgmEnabled: false },
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#17143A]/30 bg-white px-2.5 py-1 text-[10px] font-bold text-[#FF5A3C] hover:bg-[#FF5A3C] hover:text-white transition cursor-pointer"
                      >
                        Remove BGM
                      </button>
                    )}

                    {project.style.referenceBgmUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          commitProjectEdit({
                            ...project,
                            customBgmUrl: project.style.referenceBgmUrl,
                            style: { ...project.style, bgmEnabled: true },
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#7FE3FF] px-2.5 py-1 text-[10px] font-extrabold text-[#17143A] cursor-pointer"
                      >
                        Use Ref Audio
                      </button>
                    )}

                    {project.style.bgmEnabled && (
                      <div className="flex items-center gap-1.5 ml-auto text-[10px] text-[#57524C]">
                        <span>Vol</span>
                        <input
                          type="range"
                          min={2}
                          max={35}
                          value={Math.round((project.style.bgmVolume ?? 0.08) * 100)}
                          onChange={(e) =>
                            setProject({
                              ...project,
                              style: {
                                ...project.style,
                                bgmVolume: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-16 accent-[#5546FF]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 1: 6 Signature Looks, Mixed Caption Recipes & Kinetic Animations */}
            {inspectorTab === 'styles' && (
              <StudioTemplateGallery
                activeStyle={project?.style || selectedStyle}
                activeAnimation={(project?.style || selectedStyle).captionAnimation}
                onApplyStudioStyle={handleApplyStudioStyle}
                onApplyCaptionTemplate={handleApplyCaptionTemplate}
                onApplyCaptionAnimation={handleChangeGlobalAnimation}
              />
            )}

            {/* Tab 2: Active Studio Style + Selected Overlay Editor + Word Typography Editor */}
            {inspectorTab === 'words' && (
              <div className="space-y-4">
                {project && (
                  <div className="rounded-2xl border border-[#5546FF]/35 bg-[#F4F2FF] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5546FF]">
                        Active Style Look
                      </span>
                      <span className="rounded-full bg-[#BFFF0A] border border-[#17143A] px-2 py-0.5 text-[9px] font-black text-[#17143A] truncate max-w-[165px]">
                        {project.style.presetName}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C] mb-1">
                          Caption Animation
                        </label>
                        <select
                          value={project.style.captionAnimation}
                          onChange={(e) =>
                            handleChangeGlobalAnimation(e.target.value as CaptionAnimationStyle)
                          }
                          className="w-full rounded-xl border border-[#17143A]/20 bg-white px-2 py-1.5 text-[11px] font-bold text-[#17143A]"
                        >
                          {CAPTION_ANIM_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C] mb-1">
                          Visual Color Grade
                        </label>
                        <select
                          value={project.style.runtimeEffectRecipe?.colorGrade || 'neutral'}
                          onChange={(e) => {
                            const nextStyle: StyleDNA = {
                              ...project.style,
                              runtimeEffectRecipe: {
                                ...(project.style.runtimeEffectRecipe || {}),
                                colorGrade: e.target.value as ColorGradeProfile,
                              },
                            };
                            setSelectedStyle(nextStyle);
                            commitProjectEdit({ ...project, style: nextStyle });
                          }}
                          className="w-full rounded-xl border border-[#17143A]/20 bg-white px-2 py-1.5 text-[11px] font-bold text-[#17143A]"
                        >
                          {COLOR_GRADE_OPTIONS.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between rounded-xl border border-[#17143A]/15 bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#17143A]">
                        <span>Highlight Accent</span>
                        <input
                          type="color"
                          value={project.style.primaryAccent}
                          onChange={(e) => {
                            const nextStyle = { ...project.style, primaryAccent: e.target.value };
                            setSelectedStyle(nextStyle);
                            setProject({ ...project, style: nextStyle });
                          }}
                          className="h-5 w-7 cursor-pointer rounded border border-[#D5C9BC]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-xl border border-[#17143A]/15 bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#17143A]">
                        <span>Caption Ink</span>
                        <input
                          type="color"
                          value={project.style.captionTextColor}
                          onChange={(e) => {
                            const nextStyle = { ...project.style, captionTextColor: e.target.value };
                            setSelectedStyle(nextStyle);
                            setProject({ ...project, style: nextStyle });
                          }}
                          className="h-5 w-7 cursor-pointer rounded border border-[#D5C9BC]"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {selectedOverlay && project && (
                  <div className="rounded-2xl border-2 border-[#17143A] bg-[#FAF6F0] p-3 space-y-2.5 shadow-[3px_3px_0px_#17143A]">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#FF5A3C]">
                        {selectedOverlay.kind === 'sticker' ? 'Sticker Overlay' : 'Text Overlay'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          commitProjectEdit(deleteOverlayTrackItem(project, selectedOverlay.id));
                          setSelectedOverlayId(null);
                        }}
                        className="rounded-full bg-[#FF5A3C] px-2.5 py-0.5 text-[9px] font-black text-white cursor-pointer"
                      >
                        Delete Overlay
                      </button>
                    </div>

                    <input
                      type="text"
                      value={selectedOverlay.text}
                      onChange={(e) =>
                        commitProjectEdit(
                          updateOverlayTrackItem(project, {
                            ...selectedOverlay,
                            text: e.target.value,
                          })
                        )
                      }
                      className="w-full rounded-xl border border-[#D5C9BC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#17143A]"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C]">
                          X Position ({Math.round(selectedOverlay.xPct)}%)
                        </label>
                        <input
                          type="range"
                          min={12}
                          max={88}
                          value={Math.round(selectedOverlay.xPct)}
                          onChange={(e) =>
                            commitProjectEdit(
                              updateOverlayTrackItem(project, {
                                ...selectedOverlay,
                                xPct: Number(e.target.value),
                              })
                            )
                          }
                          className="w-full accent-[#FF5A3C]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C]">
                          Y Position ({Math.round(selectedOverlay.yPct)}%)
                        </label>
                        <input
                          type="range"
                          min={12}
                          max={88}
                          value={Math.round(selectedOverlay.yPct)}
                          onChange={(e) =>
                            commitProjectEdit(
                              updateOverlayTrackItem(project, {
                                ...selectedOverlay,
                                yPct: Number(e.target.value),
                              })
                            )
                          }
                          className="w-full accent-[#FF5A3C]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C]">
                          Size ({selectedOverlay.fontSizePx}px)
                        </label>
                        <input
                          type="range"
                          min={28}
                          max={120}
                          value={selectedOverlay.fontSizePx}
                          onChange={(e) =>
                            commitProjectEdit(
                              updateOverlayTrackItem(project, {
                                ...selectedOverlay,
                                fontSizePx: Number(e.target.value),
                              })
                            )
                          }
                          className="w-full accent-[#FF5A3C]"
                        />
                      </div>
                      <label className="flex flex-col text-[9px] font-bold uppercase text-[#6B645C]">
                        <span>Text</span>
                        <input
                          type="color"
                          value={selectedOverlay.color}
                          onChange={(e) =>
                            commitProjectEdit(
                              updateOverlayTrackItem(project, {
                                ...selectedOverlay,
                                color: e.target.value,
                              })
                            )
                          }
                          className="mt-1 h-6 w-full cursor-pointer rounded border border-[#D5C9BC]"
                        />
                      </label>
                      <label className="flex flex-col text-[9px] font-bold uppercase text-[#6B645C]">
                        <span>Pill Bg</span>
                        <input
                          type="color"
                          value={selectedOverlay.bgColor || '#17143A'}
                          onChange={(e) =>
                            commitProjectEdit(
                              updateOverlayTrackItem(project, {
                                ...selectedOverlay,
                                bgColor: e.target.value,
                              })
                            )
                          }
                          className="mt-1 h-6 w-full cursor-pointer rounded border border-[#D5C9BC]"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {selectedSegment ? (
                  <WordStyleEditor segment={selectedSegment} onChange={updateSegment} />
                ) : (
                  <div className="py-12 text-center text-xs text-[#6B645C]">
                    Pick an Editing Style &amp; upload your raw video in Step 01–03 to edit caption words.
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: CapCut Clip Controls (Speed, Volume, Flip, Filters), Transitions, Camera Angles, SFX & Motion */}
            {inspectorTab === 'motion' &&
              (selectedSegment ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E5DDD3] pb-3">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#5546FF]">
                        {selectedSegment.type === 'motion_highlight' && <Code2 className="h-3 w-3" />}
                        {selectedSegment.type === 'motion_highlight'
                          ? 'Motion Visual Scene'
                          : 'Speaking Clip'}
                      </span>
                      <div className="text-xs text-[#6B645C] font-mono mt-0.5">
                        Duration: {(selectedSegment.endSec - selectedSegment.startSec).toFixed(2)}s •{' '}
                        {(selectedSegment.playbackRate ?? 1).toFixed(2)}x
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSegmentType(selectedSegment)}
                      className="rounded-full bg-[#17143A] px-3 py-1.5 text-[11px] font-bold text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white transition cursor-pointer"
                    >
                      {selectedSegment.type === 'a_roll'
                        ? 'Add Motion FX'
                        : 'Back to Video'}
                    </button>
                  </div>

                  {/* CapCut Speed, Audio, Flip & Adjustments */}
                  <div className="rounded-2xl border-2 border-[#17143A] bg-[#F4F2FF] p-3 space-y-3 shadow-[3px_3px_0px_#17143A]">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#17143A]">
                      <span>CapCut Clip Controls</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSegment({ ...selectedSegment, flipH: !selectedSegment.flipH })
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-black border border-[#17143A] cursor-pointer ${
                          selectedSegment.flipH
                            ? 'bg-[#BFFF0A] text-[#17143A]'
                            : 'bg-white text-[#17143A]'
                        }`}
                      >
                        Flip H {selectedSegment.flipH ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div>
                      <div className="text-[9px] font-bold uppercase text-[#6B645C] mb-1">
                        Playback Speed ({(selectedSegment.playbackRate ?? 1).toFixed(2)}x)
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => {
                          const activeRate = Math.abs((selectedSegment.playbackRate ?? 1) - r) < 0.05;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => {
                                if (!project) return;
                                const updatedSegs = project.segments.map((s) =>
                                  s.id === selectedSegment.id ? { ...s, playbackRate: r } : s
                                );
                                const repacked = repackSegmentsContiguously(updatedSegs);
                                commitProjectEdit({
                                  ...project,
                                  segments: repacked.segments,
                                  durationSec: repacked.durationSec,
                                });
                              }}
                              className={`rounded-lg border py-1 text-[10px] font-black cursor-pointer ${
                                activeRate
                                  ? 'border-[#17143A] bg-[#17143A] text-[#BFFF0A]'
                                  : 'border-[#D5C9BC] bg-white text-[#17143A]'
                              }`}
                            >
                              {r}x
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateSegment({ ...selectedSegment, muted: !selectedSegment.muted })
                        }
                        className={`rounded-full border px-2.5 py-1 text-[10px] font-black shrink-0 cursor-pointer ${
                          selectedSegment.muted
                            ? 'border-[#FF5A3C] bg-[#FF5A3C] text-white'
                            : 'border-[#17143A] bg-white text-[#17143A]'
                        }`}
                      >
                        {selectedSegment.muted ? 'Muted' : 'Audio On'}
                      </button>
                      <div className="flex-1">
                        <div className="flex justify-between text-[9px] font-bold text-[#6B645C]">
                          <span>Clip Volume</span>
                          <span>{Math.round((selectedSegment.volume ?? 1) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          value={Math.round((selectedSegment.volume ?? 1) * 100)}
                          onChange={(e) =>
                            updateSegment({
                              ...selectedSegment,
                              volume: Number(e.target.value) / 100,
                              muted: Number(e.target.value) === 0,
                            })
                          }
                          className="w-full accent-[#5546FF]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#17143A]/10">
                      <div>
                        <label className="block text-[8px] font-bold uppercase text-[#6B645C]">
                          Bright{' '}
                          {Math.round(
                            ((selectedSegment.runtimeEffect?.brightness ??
                              project?.style.runtimeEffectRecipe?.brightness ??
                              1) as number) * 100
                          )}
                          %
                        </label>
                        <input
                          type="range"
                          min={70}
                          max={140}
                          value={Math.round(
                            ((selectedSegment.runtimeEffect?.brightness ??
                              project?.style.runtimeEffectRecipe?.brightness ??
                              1) as number) * 100
                          )}
                          onChange={(e) =>
                            updateSegment({
                              ...selectedSegment,
                              runtimeEffect: {
                                ...(selectedSegment.runtimeEffect ||
                                  project?.style.runtimeEffectRecipe ||
                                  {}),
                                brightness: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-full accent-[#5546FF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] font-bold uppercase text-[#6B645C]">
                          Contrast{' '}
                          {Math.round(
                            ((selectedSegment.runtimeEffect?.contrastBoost ??
                              project?.style.runtimeEffectRecipe?.contrastBoost ??
                              1) as number) * 100
                          )}
                          %
                        </label>
                        <input
                          type="range"
                          min={75}
                          max={145}
                          value={Math.round(
                            ((selectedSegment.runtimeEffect?.contrastBoost ??
                              project?.style.runtimeEffectRecipe?.contrastBoost ??
                              1) as number) * 100
                          )}
                          onChange={(e) =>
                            updateSegment({
                              ...selectedSegment,
                              runtimeEffect: {
                                ...(selectedSegment.runtimeEffect ||
                                  project?.style.runtimeEffectRecipe ||
                                  {}),
                                contrastBoost: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-full accent-[#5546FF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] font-bold uppercase text-[#6B645C]">
                          Sat{' '}
                          {Math.round(
                            ((selectedSegment.runtimeEffect?.saturationBoost ??
                              project?.style.runtimeEffectRecipe?.saturationBoost ??
                              1) as number) * 100
                          )}
                          %
                        </label>
                        <input
                          type="range"
                          min={50}
                          max={160}
                          value={Math.round(
                            ((selectedSegment.runtimeEffect?.saturationBoost ??
                              project?.style.runtimeEffectRecipe?.saturationBoost ??
                              1) as number) * 100
                          )}
                          onChange={(e) =>
                            updateSegment({
                              ...selectedSegment,
                              runtimeEffect: {
                                ...(selectedSegment.runtimeEffect ||
                                  project?.style.runtimeEffectRecipe ||
                                  {}),
                                saturationBoost: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-full accent-[#5546FF]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Precise Start / End Timeline Placement */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[#6B645C] mb-1">
                        Beat Start (s)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={selectedSegment.startSec}
                        onChange={(e) =>
                          updateSegment({
                            ...selectedSegment,
                            startSec: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-xl border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-1.5 text-xs text-[#121114]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[#6B645C] mb-1">
                        Beat End (s)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={selectedSegment.endSec}
                        onChange={(e) =>
                          updateSegment({
                            ...selectedSegment,
                            endSec: Math.max(
                              selectedSegment.startSec + 0.4,
                              parseFloat(e.target.value) || selectedSegment.startSec + 1
                            ),
                          })
                        }
                        className="w-full rounded-xl border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-1.5 text-xs text-[#121114]"
                      />
                    </div>
                  </div>

                  {/* Runtime Transition, Cut Angle & Open-Source Beat SFX */}
                  <div className="rounded-2xl border border-[#E5DDD3] bg-[#FAF6F0] p-3 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[#6B645C] mb-1">
                        Runtime Entry Transition
                      </label>
                      <select
                        value={selectedSegment.runtimeTransition?.kind || selectedSegment.transitionIn || 'none'}
                        onChange={(e) => {
                          const kind = e.target.value as TransitionType;
                          updateSegment({
                            ...selectedSegment,
                            transitionIn: kind,
                            runtimeTransition:
                              kind === 'none'
                                ? undefined
                                : {
                                    kind,
                                    durationFrames:
                                      selectedSegment.runtimeTransition?.durationFrames || 7,
                                    primaryColor:
                                      selectedSegment.runtimeTransition?.primaryColor ||
                                      selectedStyle.primaryAccent,
                                    secondaryColor:
                                      selectedSegment.runtimeTransition?.secondaryColor ||
                                      selectedStyle.secondaryAccent,
                                    intensity: 0.72,
                                  },
                          });
                        }}
                        className="w-full rounded-xl border border-[#D5C9BC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#121114]"
                      >
                        {RUNTIME_TRANSITION_OPTIONS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C] mb-1">
                          Cut Zoom ({(selectedSegment.zoomFrom ?? 1).toFixed(2)} →{' '}
                          {(selectedSegment.zoomTo ?? 1.07).toFixed(2)})
                        </label>
                        <input
                          type="range"
                          min={95}
                          max={125}
                          value={Math.round((selectedSegment.zoomTo ?? 1.07) * 100)}
                          onChange={(e) =>
                            updateSegment({
                              ...selectedSegment,
                              zoomTo: Number(e.target.value) / 100,
                            })
                          }
                          className="w-full accent-[#5546FF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold uppercase text-[#6B645C] mb-1">
                          Angle Tilt ({(selectedSegment.rotateDegTo ?? 0).toFixed(1)}°)
                        </label>
                        <input
                          type="range"
                          min={-40}
                          max={40}
                          value={Math.round((selectedSegment.rotateDegTo ?? 0) * 10)}
                          onChange={(e) => {
                            const deg = Number(e.target.value) / 10;
                            updateSegment({
                              ...selectedSegment,
                              rotateDegFrom: Number((deg * -0.5).toFixed(2)),
                              rotateDegTo: deg,
                            });
                          }}
                          className="w-full accent-[#5546FF]"
                        />
                      </div>
                    </div>

                    {/* Open-Source Beat SFX Search / Clear */}
                    <div className="space-y-1.5 pt-1 border-t border-[#E5DDD3]">
                      <div className="flex items-center justify-between text-[9px] font-bold uppercase text-[#6B645C]">
                        <span>Open-Source Beat SFX</span>
                        {selectedSegment.customSfxUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSegment({ ...selectedSegment, customSfxUrl: undefined })
                            }
                            className="text-[#FF5A3C] hover:underline cursor-pointer"
                          >
                            Remove SFX
                          </button>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={sfxQueryDraft}
                          onChange={(e) => setSfxQueryDraft(e.target.value)}
                          placeholder="e.g. whoosh, camera shutter, pop click"
                          className="flex-1 rounded-xl border border-[#D5C9BC] bg-white px-2.5 py-1 text-[11px] text-[#121114]"
                        />
                        <button
                          type="button"
                          disabled={isFetchingSfx}
                          onClick={() => handleFetchSegmentSfx(selectedSegment, sfxQueryDraft)}
                          className="rounded-xl bg-[#17143A] px-2.5 py-1 text-[10px] font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white disabled:opacity-50 transition cursor-pointer shrink-0"
                        >
                          {isFetchingSfx ? '...' : 'Fetch SFX'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {selectedSegment.type === 'motion_highlight' && (
                    <RuntimeMotionInspector
                      segment={selectedSegment}
                      style={selectedStyle}
                      onChange={updateSegment}
                    />
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-[#6B645C]">
                  Pick a Look &amp; upload your raw video in Step 01–03 to edit speed, filters, cuts &amp; motion.
                </div>
              ))}
          </div>
        </aside>
      </div>
      )}

      {/* Mobile Thumb-Friendly Sticky Studio Dock */}
      {route === 'studio' && (!IS_SAAS_PRODUCTION || Boolean(user)) && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t-2 border-[#17143A] bg-[#17143A] px-2 py-2 flex items-center gap-1.5 shadow-[0_-4px_20px_rgba(23,20,58,0.28)]">
          {(
            [
              { id: 'upload', label: 'Clip', icon: Upload },
              { id: 'preview', label: 'Preview', icon: Film },
              { id: 'inspector', label: 'Style', icon: Sliders },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileStudioTab(item.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-extrabold transition cursor-pointer ${
                  mobileStudioTab === item.id
                    ? 'bg-[#5546FF] text-white border border-[#BFFF0A]'
                    : 'bg-white/10 text-white/85'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
          {project && (
            <button
              type="button"
              onClick={handleRequestDownloadOrExport}
              className="inline-flex items-center justify-center gap-1 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-2.5 text-xs font-black text-[#17143A] shrink-0 cursor-pointer"
            >
              {!IS_OWNER_LOCAL_MODE && !project.paidUnlockToken ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Export
            </button>
          )}
        </div>
      )}

      {/* Desktop Studio Footer Strip (Minimal, zero pricing clutter) */}
      {route === 'studio' && (
        <footer className="hidden lg:flex bg-[#17143A] border-t-2 border-[#17143A] px-6 py-2 text-white items-center justify-between gap-2 text-[11px] shrink-0">
          <span className="font-varen-display tracking-wider uppercase text-[#BFFF0A]">
            ZINGAI STUDIO
          </span>
          <span className="font-varen-sans font-semibold text-white/75">
            On-Device Private Editing • 1080×1920 HD Export
          </span>
        </footer>
      )}

      {showUpiModal && project && (
        <UpiPaymentModal
          purpose="single_video_unlock"
          title="Unlock Full 1080p MP4 Export"
          subtitle={`Unlock full HD download for this ${
            getVideoPriceQuote(project.sourceDurationSec || project.durationSec).rangeLabel
          } Reel (₹${
            getVideoPriceQuote(project.sourceDurationSec || project.durationSec).priceInr
          }).`}
          amountInr={getVideoPriceQuote(project.sourceDurationSec || project.durationSec).priceInr}
          durationSec={project.sourceDurationSec || project.durationSec}
          projectId={project.id}
          projectTitle={project.title}
          onClose={() => setShowUpiModal(false)}
          onUnlocked={(unlockToken) => {
            setShowUpiModal(false);
            if (unlockToken) {
              setProject((prev) => (prev ? { ...prev, paidUnlockToken: unlockToken } : prev));
            }
            setShowExportModal(true);
          }}
        />
      )}

      {showExportModal && project && (
        <ExportModal
          project={project}
          onClose={() => setShowExportModal(false)}
          onExportDone={async () => {
            saveLocalProjectSnapshot(project);
            if (user) {
              await logReelMetadataToSupabase(user.id, project, 'exported');
              if (profile) {
                const usage = await recordBusinessUsage({
                  userId: user.id,
                  currentProfile: profile,
                  eventType: 'mp4_exported',
                  creditsDelta: 0,
                  description: `Exported 1080p MP4: ${project.title}`,
                  incrementExports: true,
                });
                if (usage.profile) setProfile(usage.profile);
              }
            }
          }}
        />
      )}
    </div>
  );
}

export default App;
