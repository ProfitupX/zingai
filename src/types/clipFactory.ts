import { CaptionMode, ReelProject } from './timeline.js';

export type FramingMode = 'portrait_crop' | 'landscape_blurred';

export type ClipLengthPreset = 'auto' | 'short_15_30' | 'story_30_55';

export interface FolderVideoItem {
  name: string;
  fullPath: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
}

export type ClipStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'rendering'
  | 'exported'
  | 'error';

export interface ClipCandidate {
  id: string;
  index: number;
  title: string;
  hookLine: string;
  whyViral: string;
  viralScore: number;
  topicTag: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  suggestedTemplateId: string;
  status: ClipStatus;
  error?: string;
  project?: ReelProject;
  renderJobId?: string;
  outputUrl?: string;
  exportedFilePath?: string;
}

export interface ClipFactorySession {
  id: string;
  createdAt: string;
  updatedAt: string;
  sourceFolder: string;
  sourceVideoPath: string;
  sourceName: string;
  sourceDurationSec: number;
  sourceWidth: number;
  sourceHeight: number;
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  framingMode: FramingMode;
  lengthPreset: ClipLengthPreset;
  clips: ClipCandidate[];
}
