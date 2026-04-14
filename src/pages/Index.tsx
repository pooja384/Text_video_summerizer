import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, Film, Cpu, ArrowRight, Layers, Zap, Link } from "lucide-react";
import { toast } from "sonner";
import Dropzone from "@/components/Dropzone";
import FeatureCard from "@/components/FeatureCard";
import WaveformProcessing from "@/components/WaveformProcessing";
import {
  extractTextFromFile,
  normalizeLinkInput,
  summarizeContent,
  summarizeVideoFile,
  type SummaryResult,
} from "@/lib/summarize";

const features = [
  {
    icon: FileText,
    title: "Text Distillation",
    description: "Upload PDFs or documents. Extract key insights, action items, and structured summaries in seconds.",
    meta: "NLP",
  },
  {
    icon: Film,
    title: "Video Summarization",
    description: "Process video files with speech-to-text transcription and timeline-aware summarization.",
    meta: "STT + AI",
  },
  {
    icon: Layers,
    title: "Density Control",
    description: "Toggle between executive summary and deep-dive analysis. Adjust output granularity to your needs.",
    meta: "Adaptive",
  },
  {
    icon: Zap,
    title: "Source Tracing",
    description: "Click any summary point to jump to the exact timestamp or paragraph in the source material.",
    meta: "Precision",
  },
];

const Index = () => {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [submittedLink, setSubmittedLink] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isVideo = uploadedFile?.type.startsWith("video/");
  const isLink = !!submittedLink;

  const handleFileDrop = async (file: File) => {
    setUploadedFile(file);
    setSubmittedLink(null);
    setIsProcessing(true);
    setResult(null);
    setError(null);

    try {
      const text = await extractTextFromFile(file);
      console.log("Extracted text length:", text.length, "Preview:", text.slice(0, 200));
      if (!text.trim()) throw new Error("We couldn't extract readable text from this file.");
      const data = await summarizeContent(text, "document");
      setResult(data);
    } catch (e: any) {
      if (e.message === "__VIDEO__") {
        // Handle video file separately
        try {
          const data = await summarizeVideoFile(file);
          setResult(data);
        } catch (ve: any) {
          const msg = ve.message || "Video summarization failed";
          setError(msg);
          toast.error(msg);
        }
        return;
      }
      const msg = e.message || "Summarization failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLinkSubmit = async (url: string) => {
    const normalizedUrl = normalizeLinkInput(url);

    setSubmittedLink(normalizedUrl);
    setUploadedFile(null);
    setIsProcessing(true);
    setResult(null);
    setError(null);

    try {
      const data = await summarizeContent(normalizedUrl, "link");
      setResult(data);
    } catch (e: any) {
      const msg = e.message || "Summarization failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setUploadedFile(null);
    setSubmittedLink(null);
    setResult(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border">
        <div className="max-w-[1200px] mx-auto px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-primary" />
            <span className="font-display text-base font-medium tracking-tight text-foreground">
              Synapse
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">
            Distillation Engine v1.0
          </span>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-8">
        {/* Hero */}
        <section className="py-16 space-y-4">
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", duration: 0.4, bounce: 0 }}
            className="text-4xl font-display font-medium tracking-tight text-foreground antialiased text-balance"
          >
            Distill complexity into clarity.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", duration: 0.4, bounce: 0, delay: 0.05 }}
            className="text-base leading-relaxed text-muted-foreground max-w-2xl"
          >
            Upload documents or video. Synapse extracts key insights, structures timelines,
            and generates traceable summaries — so you never read the same thing twice.
          </motion.p>
        </section>

        {/* Dropzone / Processing */}
        <section className="pb-16">
          <AnimatePresence mode="wait">
            {!uploadedFile && !submittedLink ? (
              <Dropzone key="dropzone" onFileDrop={handleFileDrop} onLinkSubmit={handleLinkSubmit} />
            ) : (
              <motion.div
                key="processing"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ type: "spring", duration: 0.4, bounce: 0 }}
                className="bg-card border border-border rounded-xl shadow-ceramic p-8 max-w-[1200px] mx-auto"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    {isLink ? (
                      <Link className="w-5 h-5 text-foreground" />
                    ) : isVideo ? (
                      <Film className="w-5 h-5 text-foreground" />
                    ) : (
                      <FileText className="w-5 h-5 text-foreground" />
                    )}
                    <div>
                      <p className="font-display text-sm font-medium text-foreground truncate max-w-md">
                        {isLink ? submittedLink : uploadedFile!.name}
                      </p>
                      {!isLink && uploadedFile && (
                        <p className="font-mono text-xs text-muted-foreground tabular-nums">
                          {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      )}
                      {isLink && (
                        <p className="font-mono text-xs text-muted-foreground">Web page</p>
                      )}
                    </div>
                  </div>
                  {isProcessing ? (
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-signal-amber/10 text-signal-amber font-mono text-xs uppercase tracking-widest border border-signal-amber/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-signal-amber animate-pulse" />
                      Processing
                    </span>
                  ) : error ? (
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-destructive/10 text-destructive font-mono text-xs uppercase tracking-widest border border-destructive/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-destructive" />
                      Error
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-accent/10 text-accent font-mono text-xs uppercase tracking-widest border border-accent/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                      Complete
                    </span>
                  )}
                </div>

                {isProcessing ? (
                  <div className="space-y-4">
                    <WaveformProcessing />
                    <p className="text-center font-mono text-xs text-muted-foreground">
                      {isLink
                        ? "Fetching and analyzing web content..."
                        : isVideo
                        ? "Extracting audio transcript..."
                        : "Analyzing document with AI..."}
                    </p>
                  </div>
                ) : error ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-destructive/5 border border-destructive/20">
                      <p className="text-sm text-destructive">{error}</p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        onClick={handleReset}
                        className="px-4 py-2 rounded-sm bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity duration-200"
                      >
                        Try again
                      </button>
                    </div>
                  </div>
                ) : result ? (
                  <div className="space-y-4">
                    {/* Title & Summary */}
                    <div className="p-4 rounded-lg bg-secondary/50 border border-border">
                      <p className="font-display text-base font-medium text-foreground mb-2">
                        {result.title}
                      </p>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {result.summary}
                      </p>
                    </div>

                    {/* Key Insights */}
                    <div className="p-4 rounded-lg bg-secondary/50 border border-border">
                      <p className="font-mono text-xs text-muted-foreground uppercase tracking-widest mb-3">
                        Key Insights
                      </p>
                      <ul className="space-y-2">
                        {result.keyInsights.map((insight, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 text-sm text-foreground leading-relaxed"
                          >
                            <ArrowRight className="w-3.5 h-3.5 mt-1 text-primary flex-shrink-0" />
                            {insight}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Action Items */}
                    {result.actionItems.length > 0 && (
                      <div className="p-4 rounded-lg bg-secondary/50 border border-border">
                        <p className="font-mono text-xs text-muted-foreground uppercase tracking-widest mb-3">
                          Action Items
                        </p>
                        <ul className="space-y-2">
                          {result.actionItems.map((item, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-2 text-sm text-foreground leading-relaxed"
                            >
                              <span className="w-5 h-5 mt-0.5 rounded-sm bg-primary/10 text-primary text-xs font-mono flex items-center justify-center flex-shrink-0">
                                {i + 1}
                              </span>
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Topics */}
                    {result.topics.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {result.topics.map((topic, i) => (
                          <span
                            key={i}
                            className="px-3 py-1 rounded-sm bg-primary/10 text-primary font-mono text-xs border border-primary/20"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        onClick={handleReset}
                        className="px-4 py-2 rounded-sm bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity duration-200"
                      >
                        Process another
                      </button>
                    </div>
                  </div>
                ) : null}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Features */}
        <section className="pb-16">
          <p className="font-mono text-xs text-muted-foreground uppercase tracking-widest mb-6">
            Capabilities
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((feature, i) => (
              <FeatureCard key={feature.title} {...feature} index={i} />
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border">
        <div className="max-w-[1200px] mx-auto px-8 h-14 flex items-center justify-between">
          <span className="font-mono text-xs text-muted-foreground">
            © 2026 Synapse
          </span>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            Built with Generative AI
          </span>
        </div>
      </footer>
    </div>
  );
};

export default Index;
