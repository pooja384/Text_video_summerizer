import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function extractJsonFromResponse(response: string): unknown {
  let cleaned = response
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  const jsonStart = cleaned.search(/[\{\[]/);
  const jsonEnd = cleaned.lastIndexOf(jsonStart !== -1 && cleaned[jsonStart] === '[' ? ']' : '}');

  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error("No JSON object found in response");
  }

  cleaned = cleaned.substring(jsonStart, jsonEnd + 1);

  try {
    return JSON.parse(cleaned);
  } catch {
    cleaned = cleaned
      .replace(/,\s*}/g, "}")
      .replace(/,\s*]/g, "]")
      .replace(/[\x00-\x1F\x7F]/g, "");
    return JSON.parse(cleaned);
  }
}

function extractYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function normalizeUrl(url: string): string {
  const trimmed = url.trim();

  if (!trimmed) {
    throw new Error("URL is required");
  }

  if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

async function fetchYouTubeTranscript(videoId: string): Promise<string> {
  // Get video metadata from noembed (doesn't get rate-limited like YouTube directly)
  let videoTitle = "";
  try {
    const oembedResp = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
    if (oembedResp.ok) {
      const oembedData = await oembedResp.json();
      videoTitle = oembedData.title || "";
      console.log("Got video title from noembed:", videoTitle);
    }
  } catch { /* ignore */ }

  // Try multiple approaches to get captions/transcript
  let captionTracks: any[] = [];
  let shortDescription = "";

  // Approach 1: Innertube player API (most reliable for captions)
  try {
    const innertubeResponse = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-YouTube-Client-Name": "1",
        "X-YouTube-Client-Version": "2.20240101.00.00",
      },
      body: JSON.stringify({
        context: {
          client: {
            hl: "en",
            gl: "US",
            clientName: "WEB",
            clientVersion: "2.20240101.00.00",
            originalUrl: `https://www.youtube.com/watch?v=${videoId}`,
            platform: "DESKTOP",
          },
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });

    if (innertubeResponse.ok) {
      const data = await innertubeResponse.json();
      videoTitle = videoTitle || data.videoDetails?.title || "";
      shortDescription = data.videoDetails?.shortDescription || "";
      captionTracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      console.log(`Innertube player: captions=${captionTracks.length}, desc=${shortDescription.length}, title=${videoTitle.slice(0, 40)}`);
    } else {
      console.log(`Innertube player failed: ${innertubeResponse.status}`);
    }
  } catch (e) {
    console.error("Innertube error:", e);
  }

  // Approach 2: If no captions from player, try fetching the page HTML
  if (captionTracks.length === 0) {
    try {
      const pageResponse = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          "Cookie": "CONSENT=PENDING+987; SOCS=CAESEwgDEgk2MTkzMjMyMTkaAmVuIAEaBgiA0JyuBg",
        },
      });

      if (pageResponse.ok) {
        const html = await pageResponse.text();
        
        if (!videoTitle) {
          const titleMatch = html.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
          if (titleMatch) videoTitle = JSON.parse(`"${titleMatch[1]}"`);
        }
        if (!shortDescription) {
          const descMatch = html.match(/"shortDescription"\s*:\s*"((?:[^"\\]|\\.)*)"/);
          if (descMatch) try { shortDescription = JSON.parse(`"${descMatch[1]}"`); } catch {}
        }
        
        const tracksMatch = html.match(/"captionTracks"\s*:\s*(\[[\s\S]*?\])\s*,\s*"/);
        if (tracksMatch) {
          try { captionTracks = JSON.parse(tracksMatch[1]); } catch {}
        }
        console.log(`Page parse: captions=${captionTracks.length}, desc=${shortDescription.length}`);
      } else {
        console.log(`Page fetch failed: ${pageResponse.status}`);
        await pageResponse.text(); // consume body
      }
    } catch (e) {
      console.error("Page fetch error:", e);
    }
  }

  if (!captionTracks || captionTracks.length === 0) {
    // No captions available - use title + description as fallback
    if (shortDescription && shortDescription.length > 20) {
      console.log("No captions available, using video title + description as fallback");
      return `Video Title: ${videoTitle}\n\nVideo Description: ${shortDescription}`;
    }
    if (videoTitle) {
      console.log("No captions or description, using title-only fallback");
      return `YouTube Video Title: "${videoTitle}"\n\nNote: The video transcript and description were not accessible. Please provide a summary based on the video title, describing what this video is likely about.`;
    }
    throw new Error("Could not extract any information from this YouTube video. Please try a different video or paste the content directly.");
  }

  // Prefer English track, fallback to first
  const englishTrack = captionTracks.find((t: any) => 
    t.languageCode === "en" || t.languageCode === "en-US"
  );
  const selectedTrack = englishTrack || captionTracks[0];
  const captionUrl = selectedTrack.baseUrl;

  console.log("Fetching captions from track:", selectedTrack.languageCode);

  // Fetch the caption XML
  const captionResponse = await fetch(captionUrl);
  if (!captionResponse.ok) {
    throw new Error("Failed to fetch video captions");
  }

  const xmlText = await captionResponse.text();
  
  // Parse XML captions
  const texts = xmlText.match(/<text[^>]*>(.*?)<\/text>/gs) || [];
  const transcript = texts
    .map((t) =>
      t.replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\n/g, " ")
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  return `Video Title: ${videoTitle}\n\nTranscript: ${transcript}`;
}

async function fetchUrlContent(url: string): Promise<string> {
  const normalizedUrl = normalizeUrl(url);

  // Check if URL is a YouTube link
  const videoId = extractYouTubeVideoId(normalizedUrl);
  if (videoId) {
    console.log("Extracting YouTube transcript for video:", videoId);
    const transcript = await fetchYouTubeTranscript(videoId);
    if (!transcript || transcript.length < 20) {
      throw new Error("Could not extract meaningful transcript from this YouTube video.");
    }
    console.log("YouTube transcript length:", transcript.length);
    return transcript;
  }

  const maxRetries = 2;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(normalizedUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,text/plain,*/*",
        },
        redirect: "follow",
      });

      if (response.status === 429) {
        if (attempt < maxRetries) {
          console.log(`Rate limited, retrying in ${(attempt + 1) * 2}s...`);
          await new Promise((r) => setTimeout(r, (attempt + 1) * 2000));
          continue;
        }
        throw new Error(
          "The website is rate-limiting requests. Please try again in a minute, or paste the text content directly."
        );
      }

      if (!response.ok) {
        throw new Error(`Failed to fetch URL: HTTP ${response.status}`);
      }

      const contentType = response.headers.get("content-type") || "";

      if (contentType.includes("application/pdf")) {
        throw new Error("Direct PDF links aren't supported yet. Please upload the PDF file instead.");
      }

      if (contentType.includes("application/vnd.openxmlformats-officedocument.wordprocessingml.document")) {
        throw new Error("Direct DOCX links aren't supported yet. Please upload the document file instead.");
      }

      const text = await response.text();

      if (contentType.includes("text/html")) {
        const cleaned = text
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .replace(/<style[\s\S]*?<\/style>/gi, "")
          .replace(/<nav[\s\S]*?<\/nav>/gi, "")
          .replace(/<footer[\s\S]*?<\/footer>/gi, "")
          .replace(/<header[\s\S]*?<\/header>/gi, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/&nbsp;/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\s+/g, " ")
          .trim();
        return cleaned;
      }

      return text;
    } catch (e) {
      if (attempt === maxRetries || (e instanceof Error && e.message.includes("rate-limiting"))) {
        console.error("URL fetch error:", e);
        throw new Error(
          e instanceof Error ? e.message : "Could not fetch content from URL"
        );
      }
    }
  }
  throw new Error("Failed to fetch URL after retries");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { content, sourceType } = await req.json();

    if (!content || typeof content !== "string") {
      return new Response(
        JSON.stringify({ error: "Content is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Handle video: content is base64 audio, send directly to Gemini multimodal
    if (sourceType === "video") {
      console.log("Processing video audio, base64 length:", content.length);

      const videoSystemPrompt = `You are Synapse, an advanced AI-powered distillation engine. You receive audio from a video file. Your job is to:
1. Carefully transcribe the speech in the audio
2. Produce a comprehensive, detailed structured summary

Produce a JSON response with this exact structure:
{
  "title": "A descriptive title that captures the essence of the video",
  "summary": "A detailed 5-8 sentence summary covering all major points discussed, the context, the speaker's main arguments, conclusions, and any notable examples or data mentioned.",
  "keyInsights": ["detailed insight 1", "detailed insight 2", ...],
  "actionItems": ["specific action 1", "specific action 2", ...],
  "topics": ["topic1", "topic2", "topic3", "topic4", "topic5"]
}

Rules:
- The summary should be thorough and comprehensive (5-8 sentences), covering the full scope of the content
- Extract 5-8 key insights with enough detail that someone can understand them without watching the video
- Each insight should be 1-2 sentences long, not just a few words
- Identify 3-5 specific, actionable takeaways with clear next steps
- List 4-6 main topics/themes discussed
- Include specific details: names, numbers, dates, examples, and quotes when available
- Capture the tone and perspective of the speaker(s)
- Return ONLY valid JSON, no markdown formatting`;

      const response = await fetch(
        "https://ai.gateway.lovable.dev/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              { role: "system", content: videoSystemPrompt },
              {
                role: "user",
                content: [
                  {
                    type: "input_audio",
                    input_audio: {
                      data: content,
                      format: "wav",
                    },
                  },
                  {
                    type: "text",
                    text: "Please transcribe and summarize the audio from this video.",
                  },
                ],
              },
            ],
            response_format: { type: "json_object" },
          }),
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        console.error("AI gateway error for video:", response.status, errText);
        return new Response(
          JSON.stringify({ error: "Failed to process video audio" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const data = await response.json();
      const rawContent = data.choices?.[0]?.message?.content;

      let parsed;
      try {
        parsed = extractJsonFromResponse(rawContent);
      } catch {
        parsed = {
          title: "Video Summary",
          summary: rawContent,
          keyInsights: [rawContent],
          actionItems: [],
          topics: [],
        };
      }

      return new Response(JSON.stringify({ success: true, data: parsed }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // For links, fetch the actual webpage content
    let textToSummarize = content;
    if (sourceType === "link") {
      const url = content.trim();
      console.log("Fetching URL content:", url);
      textToSummarize = await fetchUrlContent(url);
      console.log("Fetched content length:", textToSummarize.length);
      
      if (!textToSummarize || textToSummarize.length < 50) {
        return new Response(
          JSON.stringify({ error: "Could not extract meaningful content from the URL. The page may be dynamic or require JavaScript." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const systemPrompt = `You are Synapse, an advanced AI-powered distillation engine. Your job is to deeply analyze content and produce comprehensive, detailed structured summaries.

Given the following ${sourceType || "text"} content, produce a JSON response with this exact structure:
{
  "title": "A descriptive title that captures the essence of the content",
  "summary": "A detailed 5-8 sentence summary covering all the major points, arguments, conclusions, context, and any notable data or examples. This should give a reader a thorough understanding without needing to read the original.",
  "keyInsights": ["detailed insight 1", "detailed insight 2", ...],
  "actionItems": ["specific action 1", "specific action 2", ...],
  "topics": ["topic1", "topic2", "topic3", "topic4", "topic5"]
}

Rules:
- The summary must be thorough and comprehensive (5-8 sentences), covering the full scope of the content
- Extract 5-8 key insights with enough context and detail that each one stands alone
- Each insight should be 1-2 sentences long, explaining the what AND the why
- Identify 3-5 specific, actionable takeaways with clear next steps
- List 4-6 main topics/themes covered in the content
- Include specific details: names, numbers, statistics, dates, examples, and quotes when available
- Preserve the author's main arguments and perspective
- Maintain the original context and nuance
- Return ONLY valid JSON, no markdown formatting`;

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: textToSummarize.slice(0, 30000) },
          ],
          response_format: { type: "json_object" },
        }),
      }
    );

    if (!response.ok) {
      const status = response.status;
      if (status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add funds in Settings." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errText = await response.text();
      console.error("AI gateway error:", status, errText);
      return new Response(
        JSON.stringify({ error: "Failed to generate summary" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();
    const rawContent = data.choices?.[0]?.message?.content;

    let parsed;
    try {
      parsed = extractJsonFromResponse(rawContent);
    } catch {
      parsed = {
        title: "Summary",
        summary: rawContent,
        keyInsights: [rawContent],
        actionItems: [],
        topics: [],
      };
    }

    return new Response(JSON.stringify({ success: true, data: parsed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("summarize error:", e);
    const message = e instanceof Error ? e.message : "Unknown error";
    const isUserError =
      message.includes("YouTube") ||
      message.includes("rate-limiting") ||
      message.includes("empty") ||
      message.includes("Invalid URL") ||
      message.includes("URL is required") ||
      message.includes("Failed to fetch URL: HTTP") ||
      message.includes("Direct PDF links") ||
      message.includes("Direct DOCX links");
    return new Response(
      JSON.stringify({ error: message }),
      { status: isUserError ? 400 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
