import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import { Upload, FileText, Film, Link, ArrowRight } from "lucide-react";

interface DropzoneProps {
  onFileDrop: (file: File) => void;
  onLinkSubmit: (url: string) => void;
}

const Dropzone = ({ onFileDrop, onLinkSubmit }: DropzoneProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<"file" | "link">("file");
  const [linkValue, setLinkValue] = useState("");

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragIn = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragOut = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) onFileDrop(file);
    },
    [onFileDrop]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onFileDrop(file);
    },
    [onFileDrop]
  );

  const handleLinkSubmit = () => {
    const trimmed = linkValue.trim();
    if (trimmed) {
      onLinkSubmit(trimmed);
      setLinkValue("");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", duration: 0.4, bounce: 0 }}
      className="space-y-4"
    >
      {/* Mode Toggle */}
      <div className="flex items-center gap-1 w-fit mx-auto rounded-lg bg-secondary/50 p-1 border border-border">
        <button
          onClick={() => setMode("file")}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all duration-200 ${
            mode === "file"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="flex items-center gap-2">
            <Upload className="w-3.5 h-3.5" />
            Upload File
          </span>
        </button>
        <button
          onClick={() => setMode("link")}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all duration-200 ${
            mode === "link"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="flex items-center gap-2">
            <Link className="w-3.5 h-3.5" />
            Paste Link
          </span>
        </button>
      </div>

      {mode === "file" ? (
        <label
          htmlFor="file-upload"
          className={`
            relative flex flex-col items-center justify-center
            h-[400px] w-full max-w-[1200px] mx-auto
            border-2 border-dashed rounded-xl cursor-pointer
            transition-colors duration-200
            ${isDragging
              ? "border-primary bg-primary/5"
              : "border-muted hover:border-primary/50"
            }
          `}
          onDragEnter={handleDragIn}
          onDragLeave={handleDragOut}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <input
            id="file-upload"
            type="file"
            className="sr-only"
            accept=".pdf,.docx,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.yml,.yaml,.html,.htm,.mp4,.mov,.avi,.mkv,.webm"
            onChange={handleFileSelect}
          />

          <motion.div
            animate={{ scale: isDragging ? 1.1 : 1 }}
            transition={{ type: "spring", duration: 0.2, bounce: 0 }}
            className="flex flex-col items-center gap-6"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-md bg-secondary flex items-center justify-center border border-border">
                <FileText className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="w-12 h-12 rounded-lg bg-primary flex items-center justify-center shadow-ceramic">
                <Upload className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="w-12 h-12 rounded-md bg-secondary flex items-center justify-center border border-border">
                <Film className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>

            <div className="text-center space-y-2">
              <p className="font-display text-lg font-medium text-foreground tracking-tight">
                Drop your file here
              </p>
              <p className="text-sm text-muted-foreground">
                PDF, TXT, DOCX, MP4, MOV — up to 2 GB
              </p>
            </div>

            <div className="px-4 py-2 rounded-sm bg-primary text-primary-foreground text-sm font-medium border border-primary hover:opacity-90 transition-opacity duration-200">
              Browse files
            </div>
          </motion.div>
        </label>
      ) : (
        <div className="flex flex-col items-center justify-center h-[400px] w-full max-w-[1200px] mx-auto border-2 border-dashed border-muted rounded-xl">
          <div className="flex flex-col items-center gap-6 w-full max-w-lg px-8">
            <div className="w-12 h-12 rounded-lg bg-primary flex items-center justify-center shadow-ceramic">
              <Link className="w-5 h-5 text-primary-foreground" />
            </div>

            <div className="text-center space-y-2">
              <p className="font-display text-lg font-medium text-foreground tracking-tight">
                Paste a link to summarize
              </p>
              <p className="text-sm text-muted-foreground">
                YouTube, article, blog post, or any web page
              </p>
            </div>

            <div className="flex w-full gap-2">
              <input
                type="url"
                value={linkValue}
                onChange={(e) => setLinkValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLinkSubmit()}
                placeholder="https://example.com/article"
                className="flex-1 h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
              <button
                onClick={handleLinkSubmit}
                disabled={!linkValue.trim()}
                className="h-10 px-4 rounded-sm bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity duration-200 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
              >
                Summarize
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default Dropzone;
