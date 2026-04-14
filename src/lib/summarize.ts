import { supabase } from "@/integrations/supabase/client";

export interface SummaryResult {
  title: string;
  summary: string;
  keyInsights: string[];
  actionItems: string[];
  topics: string[];
}

const TEXT_FILE_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "xml",
  "yml",
  "yaml",
  "rtf",
  "html",
  "htm",
]);

function getFileExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u0000/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function stripHtmlToText(html: string): string {
  if (typeof DOMParser === "undefined") {
    return normalizeWhitespace(html.replace(/<[^>]+>/g, " "));
  }

  const document = new DOMParser().parseFromString(html, "text/html");
  document
    .querySelectorAll("script, style, noscript, svg, iframe")
    .forEach((element) => element.remove());

  return normalizeWhitespace(
    document.body?.textContent || document.documentElement?.textContent || ""
  );
}

async function extractTextFromPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument(new Uint8Array(arrayBuffer)).promise;

  try {
    const pages: string[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const parts: string[] = [];

      for (const item of content.items) {
        if (!("str" in item)) continue;
        const textItem = item as { str: string; hasEOL?: boolean; transform?: number[] };
        parts.push(textItem.str);
        if (textItem.hasEOL) {
          parts.push("\n");
        }
      }

      const pageText = parts.join("").trim();
      if (pageText) {
        pages.push(pageText);
      }
    }

    return normalizeWhitespace(pages.join("\n\n"));
  } finally {
    pdf.destroy();
  }
}

async function extractTextFromDocx(file: File): Promise<string> {
  const mammothModule = await import("mammoth/mammoth.browser.js");
  const mammoth = (mammothModule.default ?? mammothModule) as {
    extractRawText: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
  };

  const { value } = await mammoth.extractRawText({
    arrayBuffer: await file.arrayBuffer(),
  });

  return normalizeWhitespace(value);
}

function isTextLikeFile(file: File, extension: string): boolean {
  return (
    file.type.startsWith("text/") ||
    file.type === "application/json" ||
    file.type === "application/xml" ||
    file.type === "application/xhtml+xml" ||
    TEXT_FILE_EXTENSIONS.has(extension)
  );
}

export function normalizeLinkInput(url: string): string {
  const trimmed = url.trim();

  if (!trimmed) {
    return trimmed;
  }

  if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

async function extractAudioAsBase64(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
  } catch {
    throw new Error("Could not decode audio from this video file. The format may not be supported by your browser.");
  }

  // Convert to mono WAV
  const numberOfChannels = 1;
  const sampleRate = Math.min(audioBuffer.sampleRate, 16000); // Downsample for smaller size
  const length = Math.ceil(audioBuffer.duration * sampleRate);
  const offlineCtx = new OfflineAudioContext(numberOfChannels, length, sampleRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  const renderedBuffer = await offlineCtx.startRendering();
  const channelData = renderedBuffer.getChannelData(0);

  // Encode as WAV
  const wavBuffer = encodeWAV(channelData, sampleRate);
  const base64 = btoa(
    new Uint8Array(wavBuffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
  );

  await audioContext.close();
  return base64;
}

function encodeWAV(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample

  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }

  return buffer;
}

export async function summarizeVideoFile(file: File): Promise<SummaryResult> {
  const base64Audio = await extractAudioAsBase64(file);

  // Check size - if too large, truncate (edge function body limit)
  const maxBase64Length = 4 * 1024 * 1024; // ~3MB of actual audio
  const audioData = base64Audio.length > maxBase64Length
    ? base64Audio.slice(0, maxBase64Length)
    : base64Audio;

  const { data, error } = await supabase.functions.invoke("summarize", {
    body: { content: audioData, sourceType: "video" },
  });

  if (error) {
    const msg = data?.error || error.message || "Failed to summarize video";
    throw new Error(msg);
  }
  if (!data?.success) throw new Error(data?.error || "Summarization failed");
  return data.data as SummaryResult;
}

export async function summarizeContent(
  content: string,
  sourceType: "text" | "link" | "document"
): Promise<SummaryResult> {
  const { data, error } = await supabase.functions.invoke("summarize", {
    body: { content, sourceType },
  });

  if (error) {
    // Try to extract the actual error message from the response
    const msg = data?.error || error.message || "Failed to summarize";
    throw new Error(msg);
  }
  if (!data?.success) throw new Error(data?.error || "Summarization failed");
  return data.data as SummaryResult;
}

export async function readFileAsText(file: File): Promise<string> {
  return extractTextFromFile(file);
}

export async function extractTextFromFile(file: File): Promise<string> {
  const extension = getFileExtension(file.name);

  if (file.type.startsWith("video/") || extension === "mp4" || extension === "mov" || extension === "avi" || extension === "mkv" || extension === "webm") {
    // For video files, we extract audio and send it for transcription + summarization
    throw new Error("__VIDEO__");
  }

  if (extension === "doc") {
    throw new Error("Legacy .doc files aren't supported yet. Please convert the file to .docx or PDF.");
  }

  if (file.type === "application/pdf" || extension === "pdf") {
    const text = await extractTextFromPdf(file);

    if (!text) {
      throw new Error("Couldn't extract readable text from this PDF.");
    }

    return text;
  }

  if (
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    extension === "docx"
  ) {
    const text = await extractTextFromDocx(file);

    if (!text) {
      throw new Error("Couldn't extract readable text from this DOCX file.");
    }

    return text;
  }

  if (isTextLikeFile(file, extension)) {
    const rawText = await file.text();
    const text = extension === "html" || extension === "htm" || file.type.includes("html")
      ? stripHtmlToText(rawText)
      : normalizeWhitespace(rawText);

    if (!text) {
      throw new Error("This file doesn't contain readable text.");
    }

    return text;
  }

  throw new Error(
    "Unsupported file format. Upload PDF, DOCX, TXT, MD, CSV, JSON, XML, YAML, or HTML."
  );
}
