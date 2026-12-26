import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { StyleDNA } from '../src/types/timeline';
import { callGeminiWithRetry } from './geminiDirector';
import { deleteGeminiFile, uploadFileToGemini } from './geminiFiles';
import { compressVideoForGemini, extractKeyframes, probeVideo } from './mediaProcessor';
import {
  buildStylePrompt,
  parseExtractedStyleJson,
  STYLE_DNA_SCHEMA,
} from './serverlessStyleExtractor';

export async function extractStyleFromReferenceVideo(
  referenceVideoPath: string,
  tempRootDir: string
): Promise<StyleDNA> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing in .env');

  const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
  const prompt = buildStylePrompt();
  const workDir = path.join(tempRootDir, `ref_${uuidv4().slice(0, 8)}`);
  fs.mkdirSync(workDir, { recursive: true });

  let uploadedName: string | null = null;

  try {
    try {
      const compressedPath = path.join(workDir, 'ref_compressed.mp4');
      await compressVideoForGemini(referenceVideoPath, compressedPath, 45);
      const uploaded = await uploadFileToGemini(compressedPath, 'video/mp4', apiKey);
      uploadedName = uploaded.name;

      const json = await callGeminiWithRetry(apiKey, model, {
        contents: [
          {
            parts: [
              { fileData: { mimeType: uploaded.mimeType, fileUri: uploaded.uri } },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: STYLE_DNA_SCHEMA,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      });

      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return parseExtractedStyleJson(JSON.parse(text), 'video');
    } catch (err) {
      console.warn(
        'Full-video StyleDNA fell back to keyframes:',
        err instanceof Error ? err.message : err
      );
    }

    const probe = await probeVideo(referenceVideoPath);
    const framePaths = await extractKeyframes(referenceVideoPath, workDir, probe.durationSec, 6);
    const imageParts = framePaths.map((fp) => ({
      inlineData: {
        mimeType: 'image/jpeg',
        data: fs.readFileSync(fp).toString('base64'),
      },
    }));

    const json = await callGeminiWithRetry(apiKey, model, {
      contents: [{ parts: [...imageParts, { text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: STYLE_DNA_SCHEMA,
        thinkingConfig: { thinkingLevel: 'low' },
      },
    });

    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Failed to extract Style DNA from reference video');
    return parseExtractedStyleJson(JSON.parse(text), 'keyframes');
  } finally {
    if (uploadedName) await deleteGeminiFile(uploadedName, apiKey);
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
