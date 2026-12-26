import fs from 'fs';
import path from 'path';

export interface UploadedGeminiFile {
  name: string;
  uri: string;
  mimeType: string;
}

export async function uploadFileToGemini(
  filePath: string,
  mimeType: string,
  apiKey: string
): Promise<UploadedGeminiFile> {
  const bytes = fs.readFileSync(filePath);
  const displayName = path.basename(filePath);

  const startRes = await fetch(
    'https://generativelanguage.googleapis.com/upload/v1beta/files',
    {
      method: 'POST',
      signal: AbortSignal.timeout(20000),
      headers: {
        'X-goog-api-key': apiKey,
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(bytes.length),
        'X-Goog-Upload-Header-Content-Type': mimeType,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ file: { display_name: displayName } }),
    }
  );

  if (!startRes.ok) {
    throw new Error(`Gemini File API start failed (${startRes.status}): ${await startRes.text()}`);
  }

  const uploadUrl = startRes.headers.get('x-goog-upload-url');
  if (!uploadUrl) {
    throw new Error('Missing x-goog-upload-url header from Gemini File API');
  }

  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(60000),
    headers: {
      'Content-Length': String(bytes.length),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: bytes,
  });

  if (!uploadRes.ok) {
    throw new Error(`Gemini File API upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }

  const uploaded = (await uploadRes.json()) as any;
  let fileInfo = uploaded?.file;
  if (!fileInfo?.name || !fileInfo?.uri) {
    throw new Error('Gemini File API returned incomplete file metadata');
  }

  // Poll until ACTIVE
  for (let i = 0; i < 25; i++) {
    if (fileInfo.state === 'ACTIVE') {
      return {
        name: fileInfo.name,
        uri: fileInfo.uri,
        mimeType: fileInfo.mimeType || mimeType,
      };
    }
    if (fileInfo.state === 'FAILED') {
      throw new Error('Gemini File API processing failed for reference video');
    }
    await new Promise((r) => setTimeout(r, 1200));
    const pollRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${fileInfo.name}`,
      {
        headers: { 'X-goog-api-key': apiKey },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (pollRes.ok) {
      fileInfo = await pollRes.json();
    }
  }

  throw new Error('Timed out waiting for Gemini File API video to become ACTIVE');
}

export async function deleteGeminiFile(fileName: string, apiKey: string): Promise<void> {
  try {
    await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}`, {
      method: 'DELETE',
      headers: { 'X-goog-api-key': apiKey },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Non-fatal cleanup error
  }
}
