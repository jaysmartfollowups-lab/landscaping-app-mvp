"use client";

import { useRef, useState, useCallback, useEffect } from "react";

interface HistoryItem {
  id: string;
  originalImage: string;
  resultImage: string;
  prompt: string;
  enhancedPrompt: string;
  timestamp: number;
}

const STYLE_PRESETS = [
  { icon: "🪨", label: "Stone Patio", prompt: "Natural stone patio with sandstone slabs and neat borders" },
  { icon: "🌸", label: "Cottage Garden", prompt: "Traditional English cottage garden with roses, lavender and winding paths" },
  { icon: "🛁", label: "Decking & Hot Tub", prompt: "Hardwood decking with a hot tub, mood lighting and privacy screens" },
  { icon: "⬜", label: "Modern Minimal", prompt: "Sleek modern garden with porcelain tiles, ornamental grasses and geometric raised beds" },
  { icon: "🌿", label: "Lawn Makeover", prompt: "Lush lawn with curved borders, specimen trees and a central seating area" },
  { icon: "🥬", label: "Kitchen Garden", prompt: "Productive kitchen garden with raised vegetable beds, herb borders and a greenhouse" },
];

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const sliderContainerRef = useRef<HTMLDivElement>(null);
  const editCanvasRef = useRef<HTMLCanvasElement>(null);

  // Existing state
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  // New state
  const [enhancedPrompt, setEnhancedPrompt] = useState("");
  const [showEnhancedPrompt, setShowEnhancedPrompt] = useState(false);
  const [editingEnhanced, setEditingEnhanced] = useState(false);
  const [sliderPos, setSliderPos] = useState(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [variations, setVariations] = useState<string[]>([]);
  const [selectedVariation, setSelectedVariation] = useState(0);
  const [generatingVariations, setGeneratingVariations] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [maskBase64, setMaskBase64] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showUploadSheet, setShowUploadSheet] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    setIsMobile(navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches);
  }, []);

  // Loading progress timer
  useEffect(() => {
    if (loading) {
      setLoadingProgress(0);
      setLoadingStage(0);
      let elapsed = 0;
      loadingIntervalRef.current = setInterval(() => {
        elapsed += 0.5;
        // Ease toward 95% over ~70s (never hits 100 until done)
        const pct = Math.min(95, (elapsed / 70) * 100);
        setLoadingProgress(pct);
        if (elapsed < 12) setLoadingStage(0);
        else if (elapsed < 35) setLoadingStage(1);
        else if (elapsed < 58) setLoadingStage(2);
        else setLoadingStage(3);
      }, 500);
    } else {
      if (loadingIntervalRef.current) {
        clearInterval(loadingIntervalRef.current);
        loadingIntervalRef.current = null;
      }
      setLoadingProgress(100);
      setTimeout(() => setLoadingProgress(0), 600);
    }
    return () => {
      if (loadingIntervalRef.current) clearInterval(loadingIntervalRef.current);
    };
  }, [loading]);

  // Zone edit mode
  const [zoneEditMode, setZoneEditMode] = useState(false);
  const [zonePrompt, setZonePrompt] = useState("");
  const [brushSize, setBrushSize] = useState(30);
  const [isDrawingOnCanvas, setIsDrawingOnCanvas] = useState(false);
  const [eraserActive, setEraserActive] = useState(false);
  const [hasPaintedZone, setHasPaintedZone] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStage, setLoadingStage] = useState(0);
  const loadingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load localStorage on mount
  useEffect(() => {
    const savedName = localStorage.getItem("gv_company_name") || "";
    const savedLogo = localStorage.getItem("gv_logo_url") || "";
    const savedHistory = localStorage.getItem("gv_history");
    setCompanyName(savedName);
    setLogoUrl(savedLogo);
    if (savedHistory) {
      try { setHistory(JSON.parse(savedHistory)); } catch { /* ignore */ }
    }
  }, []);

  // Speech recognition setup
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      setSpeechSupported(true);
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-GB";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const transcript = Array.from(event.results).map((r: any) => r[0].transcript).join("");
        setPrompt(transcript);
      };
      recognition.onend = () => setListening(false);
      recognition.onerror = () => setListening(false);
      recognitionRef.current = recognition;
    }
  }, []);

  // Auto-generate a mask: top 40% opaque (preserve buildings/walls/sky), bottom 60% transparent (AI edits garden)
  const generateAutoMask = (src: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        // Fully transparent = AI edits entire canvas by default
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        // Opaque white = preserve top 40% (buildings, sky, walls, fences)
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(0, 0, canvas.width, Math.floor(canvas.height * 0.4));
        resolve(canvas.toDataURL("image/png").split(",")[1]);
      };
      img.src = src;
    });
  };

  // Sync canvas pixel dimensions to its CSS display size when entering zone mode
  useEffect(() => {
    if (!zoneEditMode || !editCanvasRef.current) return;
    const canvas = editCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0) {
      canvas.width = rect.width;
      canvas.height = rect.height;
    }
    setHasPaintedZone(false);
  }, [zoneEditMode, originalImage]);

  const drawAtPoint = (x: number, y: number) => {
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    if (eraserActive) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(255,110,0,0.55)";
    }
    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    setHasPaintedZone(true);
  };

  const clearCanvas = () => {
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setHasPaintedZone(false);
  };

  const generateZoneMask = (): Promise<string | null> => {
    return new Promise((resolve) => {
      const drawCanvas = editCanvasRef.current;
      if (!drawCanvas || !originalImage) { resolve(null); return; }
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth, h = img.naturalHeight;
        // Scale drawn strokes to original image dimensions
        const scaleCanvas = document.createElement("canvas");
        scaleCanvas.width = w; scaleCanvas.height = h;
        scaleCanvas.getContext("2d")!.drawImage(drawCanvas, 0, 0, w, h);
        // Mask: white = preserve, transparent = AI edits
        const maskCanvas = document.createElement("canvas");
        maskCanvas.width = w; maskCanvas.height = h;
        const maskCtx = maskCanvas.getContext("2d")!;
        maskCtx.fillStyle = "white";
        maskCtx.fillRect(0, 0, w, h);
        const scaledData = scaleCanvas.getContext("2d")!.getImageData(0, 0, w, h);
        const maskData = maskCtx.getImageData(0, 0, w, h);
        for (let i = 0; i < scaledData.data.length; i += 4) {
          if (scaledData.data[i + 3] > 10) maskData.data[i + 3] = 0;
        }
        maskCtx.putImageData(maskData, 0, 0);
        resolve(maskCanvas.toDataURL("image/png").split(",")[1]);
      };
      img.src = originalImage;
    });
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const toggleListening = () => {
    if (!recognitionRef.current) return;
    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      setPrompt("");
      recognitionRef.current.start();
      setListening(true);
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) { setError("Please upload an image file."); return; }
    setMimeType(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = async (e) => {
      const src = e.target?.result as string;
      setOriginalImage(src);
      setResultImage(null);
      setVariations([]);
      setEnhancedPrompt("");
      setShowEnhancedPrompt(false);
      setError(null);
      const mask = await generateAutoMask(src);
      setMaskBase64(mask);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => { e.preventDefault(); setDragOver(true); }, []);
  const handleDragLeave = useCallback(() => setDragOver(false), []);

  const saveToHistory = (orig: string, result: string, userPrompt: string, aiPrompt: string) => {
    const item: HistoryItem = {
      id: Date.now().toString(),
      originalImage: orig,
      resultImage: result,
      prompt: userPrompt,
      enhancedPrompt: aiPrompt,
      timestamp: Date.now(),
    };
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, 10);
      try {
        localStorage.setItem("gv_history", JSON.stringify(next));
      } catch {
        // localStorage quota exceeded — clear history and save just this item
        try {
          localStorage.removeItem("gv_history");
          localStorage.setItem("gv_history", JSON.stringify([item]));
        } catch { /* ignore */ }
      }
      return next;
    });
  };

  const handleGenerate = async () => {
    if (!originalImage) { setError("Please upload a garden photo first."); return; }
    if (zoneEditMode) {
      if (!hasPaintedZone) { setError("Paint the zone you want to change first."); return; }
      if (!zonePrompt.trim()) { setError("Describe what to change in the painted zone."); return; }
    } else {
      if (!prompt.trim()) { setError("Please describe your vision."); return; }
    }

    setLoading(true);
    setError(null);
    setResultImage(null);
    setVariations([]);
    setShowEnhancedPrompt(false);
    setEnhancedPrompt("");

    try {
      let activePrompt: string;
      let activeMask: string | null = maskBase64;

      if (zoneEditMode) {
        // Zone edit: skip enhancement, use drawn mask
        activePrompt = zonePrompt.trim();
        activeMask = await generateZoneMask() || maskBase64;
      } else {
        // Full transform: enhance prompt first
        setEnhancing(true);
        const enhanceRes = await fetch("/api/enhance-prompt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userPrompt: prompt.trim() }),
        });
        const enhanceData = await enhanceRes.json();
        activePrompt = enhanceData.enhancedPrompt || prompt.trim();
        setEnhancedPrompt(activePrompt);
        setShowEnhancedPrompt(true);
        setEnhancing(false);
      }

      const base64Data = originalImage.split(",")[1];
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64Data, prompt: activePrompt, mimeType, maskBase64: activeMask }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed. Please try again.");
      const newResult = `data:image/png;base64,${data.resultBase64}`;
      setResultImage(newResult);
      setSliderPos(50);
      saveToHistory(originalImage, newResult, zoneEditMode ? zonePrompt.trim() : prompt.trim(), activePrompt);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setEnhancing(false);
    }
  };

  const handleGenerateVariations = async () => {
    if (!originalImage || !enhancedPrompt) return;
    setGeneratingVariations(true);
    setError(null);
    const base64Data = originalImage.split(",")[1];

    try {
      const results = await Promise.all(
        ["variation 1", "variation 2", "variation 3"].map((suffix) =>
          fetch("/api/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageBase64: base64Data, prompt: `${enhancedPrompt} — ${suffix}`, mimeType, maskBase64 }),
          }).then((r) => r.json())
        )
      );
      const imgs = results
        .filter((d) => d.resultBase64)
        .map((d) => `data:image/png;base64,${d.resultBase64}`);
      setVariations(imgs);
      setSelectedVariation(0);
      if (imgs[0]) setResultImage(imgs[0]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Variations failed.");
    } finally {
      setGeneratingVariations(false);
    }
  };

  // Before/after slider — mouse
  const handleSliderMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingSlider(true);
  };

  const handleSliderMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDraggingSlider || !sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    setSliderPos((x / rect.width) * 100);
  }, [isDraggingSlider]);

  const handleSliderMouseUp = useCallback(() => setIsDraggingSlider(false), []);

  // Before/after slider — touch
  const handleSliderTouchMove = useCallback((e: React.TouchEvent) => {
    if (!sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.touches[0].clientX - rect.left, rect.width));
    setSliderPos((x / rect.width) * 100);
  }, []);

  const handleDownload = () => {
    if (!resultImage) return;
    const a = document.createElement("a");
    a.href = resultImage;
    a.download = `${companyName ? companyName.replace(/\s+/g, "-") : "green-vision"}-vision.png`;
    a.click();
  };

  const handleShare = async () => {
    if (!resultImage) return;
    try {
      const res = await fetch(resultImage);
      const blob = await res.blob();
      const file = new File([blob], "garden-vision.png", { type: "image/png" });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: "Garden Vision", text: "See how AI transformed this garden!", files: [file] });
      } else {
        await navigator.clipboard.writeText(resultImage);
        showToast("Copied to clipboard!");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(resultImage);
        showToast("Copied to clipboard!");
      } catch {
        showToast("Share not supported on this device.");
      }
    }
  };

  const saveSettings = () => {
    localStorage.setItem("gv_company_name", companyName);
    localStorage.setItem("gv_logo_url", logoUrl);
    setShowSettings(false);
    showToast("Settings saved!");
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem("gv_history");
  };

  const restoreFromHistory = (item: HistoryItem) => {
    setOriginalImage(item.originalImage);
    setResultImage(item.resultImage);
    setPrompt(item.prompt);
    setEnhancedPrompt(item.enhancedPrompt);
    setShowEnhancedPrompt(true);
    setSliderPos(50);
    setVariations([]);
    setZoneEditMode(false);
    setShowHistory(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const displayResult = variations.length > 0 ? variations[selectedVariation] : resultImage;

  return (
    <main
      className="min-h-screen"
      style={{ background: "#0a1a0a" }}
      onMouseMove={handleSliderMouseMove}
      onMouseUp={handleSliderMouseUp}
    >
      {/* Toast */}
      {toastMsg && (
        <div
          className="fixed top-4 left-1/2 z-50 px-5 py-3 rounded-2xl text-sm font-semibold"
          style={{
            transform: "translateX(-50%)",
            background: "rgba(34,197,94,0.18)",
            border: "1px solid rgba(34,197,94,0.45)",
            color: "#22c55e",
            backdropFilter: "blur(12px)",
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Header */}
      <header
        className="sticky top-0 z-10 px-4 py-4 flex items-center gap-3"
        style={{
          background: "rgba(10, 26, 10, 0.92)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(34, 197, 94, 0.15)",
        }}
      >
        {logoUrl && (
          <img src={logoUrl} alt="Logo" style={{ height: "32px", width: "32px", objectFit: "contain", borderRadius: "6px" }} />
        )}
        <span className="text-2xl" role="img" aria-label="leaf">🌿</span>
        <div className="flex-1">
          <h1 className="text-lg font-bold leading-none" style={{ color: "#22c55e" }}>Green Vision AI</h1>
          <p className="text-xs leading-none mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>
            {companyName || "AI Garden Visualisation"}
          </p>
        </div>
        {/* Settings gear */}
        <button
          onClick={() => setShowSettings(true)}
          className="w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200"
          style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}
          title="Settings"
        >
          <span style={{ fontSize: "18px" }}>⚙️</span>
        </button>
      </header>

      <div className="px-4 py-6 max-w-2xl mx-auto space-y-5">

        {/* Step 1 — Upload */}
        <section>
          <label className="block text-sm font-semibold mb-2" style={{ color: "rgba(255,255,255,0.7)" }}>
            <span style={{ color: "#22c55e" }}>01 </span>Upload Garden Photo
          </label>
          <div
            className="relative rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer overflow-hidden"
            style={{
              borderColor: dragOver ? "#22c55e" : "rgba(34, 197, 94, 0.25)",
              background: dragOver ? "rgba(34, 197, 94, 0.06)" : "rgba(255,255,255,0.02)",
              minHeight: originalImage ? "auto" : "180px",
            }}
            onClick={() => isMobile ? setShowUploadSheet(true) : fileInputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            role="button"
            tabIndex={0}
            aria-label="Upload garden photo"
            onKeyDown={(e) => e.key === "Enter" && (isMobile ? setShowUploadSheet(true) : fileInputRef.current?.click())}
          >
            {/* Gallery picker */}
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => { e.target.files?.[0] && handleFile(e.target.files[0]); e.target.value = ""; }} />
            {/* Camera (back lens) */}
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={(e) => { e.target.files?.[0] && handleFile(e.target.files[0]); e.target.value = ""; }} />
            {originalImage ? (
              <div className="relative">
                <img src={originalImage} alt="Uploaded garden" className="w-full rounded-2xl"
                  style={{ maxHeight: "300px", objectFit: "cover", display: "block" }} />
                {/* Zone edit canvas overlay */}
                {zoneEditMode && (
                  <canvas
                    ref={editCanvasRef}
                    style={{
                      position: "absolute", inset: 0, width: "100%", height: "100%",
                      borderRadius: "1rem", cursor: eraserActive ? "cell" : "crosshair",
                      touchAction: "none",
                    }}
                    onPointerDown={(e) => {
                      setIsDrawingOnCanvas(true);
                      (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
                      const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
                      drawAtPoint(e.clientX - rect.left, e.clientY - rect.top);
                    }}
                    onPointerMove={(e) => {
                      if (!isDrawingOnCanvas) return;
                      const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
                      drawAtPoint(e.clientX - rect.left, e.clientY - rect.top);
                    }}
                    onPointerUp={() => setIsDrawingOnCanvas(false)}
                    onPointerLeave={() => setIsDrawingOnCanvas(false)}
                  />
                )}
                {!zoneEditMode && (
                  <div className="absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-medium"
                    style={{ background: "rgba(10,26,10,0.85)", border: "1px solid rgba(34,197,94,0.4)", color: "#22c55e" }}>
                    Tap to change
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
                  style={{ background: "rgba(34, 197, 94, 0.08)", border: "1px solid rgba(34, 197, 94, 0.2)" }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                </div>
                <p className="font-semibold text-white mb-1">Tap to upload or drag & drop</p>
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>JPG, PNG, HEIC supported</p>
              </div>
            )}
          </div>
        </section>

        {/* Mode toggle — only when image is uploaded */}
        {originalImage && (
          <div className="flex gap-2">
            <button
              onClick={() => { setZoneEditMode(false); clearCanvas(); }}
              className="flex-1 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-200"
              style={{
                background: !zoneEditMode ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.03)",
                border: !zoneEditMode ? "1.5px solid #22c55e" : "1px solid rgba(255,255,255,0.08)",
                color: !zoneEditMode ? "#22c55e" : "rgba(255,255,255,0.5)",
                cursor: "pointer",
              }}
            >
              🖼 Full Transform
            </button>
            <button
              onClick={() => setZoneEditMode(true)}
              className="flex-1 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-200"
              style={{
                background: zoneEditMode ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.03)",
                border: zoneEditMode ? "1.5px solid #22c55e" : "1px solid rgba(255,255,255,0.08)",
                color: zoneEditMode ? "#22c55e" : "rgba(255,255,255,0.5)",
                cursor: "pointer",
              }}
            >
              ✏️ Zone Edit
            </button>
          </div>
        )}

        {/* Zone edit controls — shown instead of Steps 2 & 3 */}
        {zoneEditMode && originalImage && (
          <section className="space-y-3">
            {/* Instructions */}
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>
              Paint over the area you want to change, then describe what to put there.
            </p>
            {/* Brush controls */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setEraserActive(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                style={{
                  background: !eraserActive ? "rgba(255,110,0,0.15)" : "rgba(255,255,255,0.04)",
                  border: !eraserActive ? "1.5px solid rgba(255,110,0,0.6)" : "1px solid rgba(255,255,255,0.08)",
                  color: !eraserActive ? "#ff6e00" : "rgba(255,255,255,0.5)",
                  cursor: "pointer",
                }}
              >
                🖌 Paint
              </button>
              <button
                onClick={() => setEraserActive(true)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                style={{
                  background: eraserActive ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.04)",
                  border: eraserActive ? "1.5px solid rgba(255,255,255,0.5)" : "1px solid rgba(255,255,255,0.08)",
                  color: eraserActive ? "white" : "rgba(255,255,255,0.5)",
                  cursor: "pointer",
                }}
              >
                ⌫ Erase
              </button>
              <button
                onClick={clearCanvas}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.4)", cursor: "pointer" }}
              >
                Clear
              </button>
            </div>
            {/* Brush size */}
            <div className="flex items-center gap-3">
              <span className="text-xs" style={{ color: "rgba(255,255,255,0.4)", flexShrink: 0 }}>Brush size</span>
              <input
                type="range" min={10} max={80} value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="flex-1 accent-green-500"
              />
              <span className="text-xs w-6 text-center" style={{ color: "rgba(255,255,255,0.4)" }}>{brushSize}</span>
            </div>
            {/* Zone prompt */}
            <div>
              <label className="block text-sm font-semibold mb-2" style={{ color: "rgba(255,255,255,0.7)" }}>
                <span style={{ color: "#22c55e" }}>✏️ </span>What to change in this zone
              </label>
              <textarea
                value={zonePrompt}
                onChange={(e) => setZonePrompt(e.target.value)}
                placeholder='e.g. "Replace this mulch with grey slate pavers" or "Change these hostas to lavender"'
                rows={3}
                className="w-full rounded-2xl px-4 py-3 text-sm resize-none outline-none"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: "#ffffff",
                  lineHeight: "1.6",
                }}
                onFocus={(e) => { e.target.style.borderColor = "rgba(34,197,94,0.5)"; e.target.style.boxShadow = "0 0 0 3px rgba(34,197,94,0.08)"; }}
                onBlur={(e) => { e.target.style.borderColor = "rgba(255,255,255,0.08)"; e.target.style.boxShadow = "none"; }}
              />
            </div>
          </section>
        )}

        {/* Step 2 — Style Presets */}
        <section style={{ display: zoneEditMode ? "none" : undefined }}>
          <label className="block text-sm font-semibold mb-2" style={{ color: "rgba(255,255,255,0.7)" }}>
            <span style={{ color: "#22c55e" }}>02 </span>Choose a Style
            <span className="ml-2 text-xs font-normal" style={{ color: "rgba(255,255,255,0.35)" }}>— or describe your own below</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {STYLE_PRESETS.map((preset, i) => (
              <button
                key={i}
                onClick={() => {
                  setSelectedPreset(i);
                  setPrompt(preset.prompt);
                }}
                className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-sm font-medium text-left transition-all duration-200"
                style={{
                  background: selectedPreset === i ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.03)",
                  border: selectedPreset === i ? "1.5px solid #22c55e" : "1px solid rgba(255,255,255,0.08)",
                  color: selectedPreset === i ? "#22c55e" : "rgba(255,255,255,0.7)",
                  cursor: "pointer",
                }}
              >
                <span style={{ fontSize: "18px", flexShrink: 0 }}>{preset.icon}</span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Step 3 — Describe Vision */}
        <section style={{ display: zoneEditMode ? "none" : undefined }}>
          <label className="block text-sm font-semibold mb-2" style={{ color: "rgba(255,255,255,0.7)" }}>
            <span style={{ color: "#22c55e" }}>03 </span>Describe Your Vision
            <span className="ml-2 text-xs font-normal" style={{ color: "rgba(255,255,255,0.35)" }}>— type or speak</span>
          </label>
          <div className="relative">
            <textarea
              value={prompt}
              onChange={(e) => { setPrompt(e.target.value); setSelectedPreset(null); }}
              placeholder={listening ? "Listening... speak now" : "e.g. I want a patio with a hot tub, mood lighting and flowers along the fence"}
              rows={4}
              className="w-full rounded-2xl px-4 py-3 text-sm resize-none outline-none transition-all duration-200"
              style={{
                background: listening ? "rgba(34,197,94,0.06)" : "rgba(255,255,255,0.04)",
                border: listening ? "1px solid rgba(34,197,94,0.5)" : "1px solid rgba(255,255,255,0.08)",
                color: "#ffffff",
                lineHeight: "1.6",
                paddingRight: speechSupported ? "52px" : "16px",
              }}
              onFocus={(e) => { e.target.style.borderColor = "rgba(34, 197, 94, 0.5)"; e.target.style.boxShadow = "0 0 0 3px rgba(34, 197, 94, 0.08)"; }}
              onBlur={(e) => { if (!listening) { e.target.style.borderColor = "rgba(255,255,255,0.08)"; e.target.style.boxShadow = "none"; } }}
            />
            {speechSupported && (
              <button
                onClick={toggleListening}
                className="absolute right-3 top-3 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200"
                style={{ background: listening ? "#22c55e" : "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)" }}
                title={listening ? "Stop listening" : "Speak your vision"}
              >
                {listening ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#0a1a0a"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round">
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                    <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" />
                  </svg>
                )}
              </button>
            )}
          </div>
          {listening && (
            <p className="text-xs mt-2 flex items-center gap-2" style={{ color: "#22c55e" }}>
              <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Listening — tap the mic again to stop
            </p>
          )}
          <p className="text-xs mt-2" style={{ color: "rgba(255,255,255,0.3)" }}>
            AI will enhance your description into a professional landscape brief
          </p>
        </section>

        {/* Enhanced Prompt Card */}
        {showEnhancedPrompt && enhancedPrompt && (
          <div className="rounded-2xl p-4" style={{ background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.2)" }}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold" style={{ color: "#22c55e" }}>✨ AI interpreted your vision as:</span>
              <div className="flex gap-3">
                <button
                  onClick={() => setEditingEnhanced(!editingEnhanced)}
                  className="text-xs underline"
                  style={{ color: "rgba(255,255,255,0.5)", background: "none", border: "none", cursor: "pointer" }}
                >
                  {editingEnhanced ? "Done" : "Edit"}
                </button>
                <button
                  onClick={() => setShowEnhancedPrompt(false)}
                  className="text-xs"
                  style={{ color: "rgba(255,255,255,0.35)", background: "none", border: "none", cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>
            </div>
            {editingEnhanced ? (
              <textarea
                value={enhancedPrompt}
                onChange={(e) => setEnhancedPrompt(e.target.value)}
                rows={3}
                className="w-full rounded-xl px-3 py-2 text-sm resize-none outline-none"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(34,197,94,0.3)",
                  color: "#fff",
                  lineHeight: "1.6",
                }}
              />
            ) : (
              <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.65)", fontStyle: "italic" }}>
                {enhancedPrompt}
              </p>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-xl px-4 py-3 text-sm"
            style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", color: "#fca5a5" }}>
            {error}
          </div>
        )}

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="w-full py-4 rounded-2xl font-bold text-base transition-all duration-200 flex items-center justify-center gap-3"
          style={{
            background: loading ? "rgba(34, 197, 94, 0.3)" : "#22c55e",
            color: loading ? "rgba(255,255,255,0.5)" : "#0a1a0a",
            cursor: loading ? "not-allowed" : "pointer",
            boxShadow: loading ? "none" : "0 4px 24px rgba(34, 197, 94, 0.35)",
            fontSize: "16px",
          }}
        >
          {loading ? (
            <>
              <svg className="animate-spin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
              {zoneEditMode ? "Applying zone edit..." : enhancing ? "Understanding your vision..." : "Creating your garden..."}
            </>
          ) : (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" />
              </svg>
              {zoneEditMode ? "Apply Zone Edit" : "Generate My Vision"}
            </>
          )}
        </button>

        {/* Generate Variations Button */}
        {resultImage && !loading && (
          <button
            onClick={handleGenerateVariations}
            disabled={generatingVariations}
            className="w-full py-3.5 rounded-2xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(34,197,94,0.3)",
              color: generatingVariations ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.75)",
              cursor: generatingVariations ? "not-allowed" : "pointer",
            }}
          >
            {generatingVariations ? (
              <>
                <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                </svg>
                Generating 3 variations...
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M17.5 17.5l3 3M14 17.5h7" />
                </svg>
                Generate 3 Variations
              </>
            )}
          </button>
        )}

        {loading && (
          <div className="py-3">
            {/* Stage label */}
            <p className="text-sm text-center mb-2" style={{ color: "rgba(255,255,255,0.6)" }}>
              {enhancing
                ? "Understanding your vision..."
                : [
                    "Analysing your garden...",
                    "Applying your design...",
                    "Adding finishing touches...",
                    "Almost there...",
                  ][loadingStage]}
            </p>
            {/* Progress bar */}
            <div className="rounded-full overflow-hidden" style={{ height: 6, background: "rgba(255,255,255,0.08)" }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${loadingProgress}%`,
                  background: "linear-gradient(90deg, #16a34a, #22c55e)",
                  transition: "width 0.5s ease-out",
                }}
              />
            </div>
            <p className="text-xs text-center mt-2" style={{ color: "rgba(255,255,255,0.3)" }}>
              Typically 30–70 seconds
            </p>
          </div>
        )}

        {/* Result — Before/After Slider */}
        {displayResult && originalImage && (
          <section>
            <p className="text-sm font-semibold mb-3" style={{ color: "rgba(255,255,255,0.7)" }}>
              <span style={{ color: "#22c55e" }}>04 </span>Your Transformation
            </p>

            {/* Slider container */}
            <div
              ref={sliderContainerRef}
              className="relative rounded-2xl overflow-hidden select-none"
              style={{
                height: "260px",
                cursor: "ew-resize",
              }}
              onMouseMove={handleSliderMouseMove}
              onTouchMove={handleSliderTouchMove}
              onTouchStart={() => {}}
            >
              {/* Before image — full width base */}
              <img
                src={originalImage}
                alt="Before"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
              {/* After image — clipped */}
              <img
                src={displayResult}
                alt="After"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                  clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                }}
              />
              {/* Drag handle line */}
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: `${sliderPos}%`,
                  transform: "translateX(-50%)",
                  width: "2px",
                  background: "#fff",
                  zIndex: 3,
                }}
              >
                {/* Circle handle */}
                <div
                  onMouseDown={handleSliderMouseDown}
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    setIsDraggingSlider(true);
                  }}
                  onTouchEnd={() => setIsDraggingSlider(false)}
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%)",
                    width: "40px",
                    height: "40px",
                    borderRadius: "50%",
                    background: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 2px 12px rgba(0,0,0,0.4)",
                    cursor: "ew-resize",
                    fontSize: "14px",
                    fontWeight: "bold",
                    color: "#333",
                    userSelect: "none",
                  }}
                >
                  ◀▶
                </div>
              </div>
              {/* BEFORE label */}
              <div style={{
                position: "absolute", bottom: "10px", left: "12px", zIndex: 4,
                background: "rgba(0,0,0,0.55)", color: "#fff",
                padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em",
              }}>BEFORE</div>
              {/* AFTER label */}
              <div style={{
                position: "absolute", bottom: "10px", right: "12px", zIndex: 4,
                background: "rgba(34,197,94,0.7)", color: "#fff",
                padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em",
              }}>AFTER</div>
            </div>

            {/* Variations thumbnails */}
            {variations.length > 0 && (
              <div className="mt-3">
                <p className="text-xs mb-2" style={{ color: "rgba(255,255,255,0.4)" }}>3 Variations — tap to preview</p>
                <div className="flex gap-2">
                  {variations.map((v, i) => (
                    <button
                      key={i}
                      onClick={() => { setSelectedVariation(i); setResultImage(v); }}
                      className="flex-1 rounded-xl overflow-hidden transition-all duration-200"
                      style={{
                        border: selectedVariation === i ? "2px solid #22c55e" : "2px solid rgba(255,255,255,0.08)",
                        padding: 0,
                        cursor: "pointer",
                        background: "none",
                      }}
                    >
                      <img src={v} alt={`Variation ${i + 1}`}
                        style={{ display: "block", width: "100%", aspectRatio: "1/1", objectFit: "cover" }} />
                      <div className="text-center py-1 text-xs" style={{ color: selectedVariation === i ? "#22c55e" : "rgba(255,255,255,0.4)" }}>
                        V{i + 1}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Download + Share buttons */}
            <div className="flex gap-2 mt-4">
              <button
                onClick={handleDownload}
                className="flex-1 py-3.5 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-200"
                style={{ background: "rgba(34, 197, 94, 0.1)", border: "1px solid rgba(34, 197, 94, 0.3)", color: "#22c55e", cursor: "pointer" }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download
              </button>
              <button
                onClick={handleShare}
                className="flex-1 py-3.5 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-200"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)", cursor: "pointer" }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
                Share
              </button>
            </div>

            <div className="flex gap-2 mt-2">
              <button
                onClick={() => { setResultImage(null); setPrompt(""); setVariations([]); setEnhancedPrompt(""); setShowEnhancedPrompt(false); setSelectedPreset(null); setZoneEditMode(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                className="flex-1 py-3 rounded-2xl text-sm font-medium"
                style={{ color: "rgba(255,255,255,0.5)", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", cursor: "pointer" }}
              >
                Re-Design
              </button>
              <button
                onClick={() => { setResultImage(null); setPrompt(""); setOriginalImage(null); setVariations([]); setEnhancedPrompt(""); setShowEnhancedPrompt(false); setSelectedPreset(null); setMaskBase64(null); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                className="flex-1 py-3 rounded-2xl text-sm font-medium"
                style={{ color: "rgba(255,255,255,0.3)", background: "transparent", border: "1px solid rgba(255,255,255,0.06)", cursor: "pointer" }}
              >
                New Photo
              </button>
            </div>
          </section>
        )}

        {/* Recent Transformations — History */}
        {history.length > 0 && (
          <section>
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="w-full flex items-center justify-between py-2 text-sm font-semibold"
              style={{ color: "rgba(255,255,255,0.6)", background: "none", border: "none", cursor: "pointer" }}
            >
              <span>Recent Transformations ({history.length})</span>
              <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.35)" }}>{showHistory ? "▲ Hide" : "▼ Show"}</span>
            </button>
            {showHistory && (
              <div className="rounded-2xl p-3 space-y-3" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
                {history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => restoreFromHistory(item)}
                    className="w-full flex items-center gap-3 rounded-xl p-2 text-left transition-all duration-200"
                    style={{ background: "none", border: "none", cursor: "pointer" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(34,197,94,0.06)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "none"; }}
                  >
                    <img src={item.originalImage} alt="Before" style={{ width: "52px", height: "52px", objectFit: "cover", borderRadius: "10px", flexShrink: 0 }} />
                    <span style={{ fontSize: "14px", color: "rgba(255,255,255,0.4)" }}>→</span>
                    <img src={item.resultImage} alt="After" style={{ width: "52px", height: "52px", objectFit: "cover", borderRadius: "10px", flexShrink: 0, border: "1.5px solid rgba(34,197,94,0.3)" }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate" style={{ color: "rgba(255,255,255,0.65)" }}>{item.prompt}</p>
                      <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.28)" }}>
                        {new Date(item.timestamp).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </button>
                ))}
                <div className="pt-1 text-center">
                  <button
                    onClick={clearHistory}
                    className="text-xs underline"
                    style={{ color: "rgba(255,255,255,0.25)", background: "none", border: "none", cursor: "pointer" }}
                  >
                    Clear history
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        <footer className="text-center pt-2 pb-8">
          <p className="text-xs" style={{ color: "rgba(255,255,255,0.18)" }}>
            Powered by Green Vision AI · For landscaping professionals
          </p>
        </footer>
      </div>

      {/* Upload Action Sheet */}
      {showUploadSheet && (
        <>
          <div
            onClick={() => setShowUploadSheet(false)}
            style={{ position: "fixed", inset: 0, zIndex: 40, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
          />
          <div style={{
            position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 50,
            background: "#111a11",
            borderTop: "1px solid rgba(34,197,94,0.2)",
            borderRadius: "24px 24px 0 0",
            padding: "20px 16px 40px",
            maxWidth: "640px",
            margin: "0 auto",
          }}>
            <p className="text-sm font-semibold text-center mb-4" style={{ color: "rgba(255,255,255,0.55)" }}>Add Garden Photo</p>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => { setShowUploadSheet(false); setTimeout(() => cameraInputRef.current?.click(), 100); }}
                className="w-full py-4 rounded-2xl font-semibold text-base flex items-center justify-center gap-3"
                style={{ background: "#22c55e", color: "#0a1a0a", cursor: "pointer", border: "none" }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/>
                </svg>
                Take Photo
              </button>
              <button
                onClick={() => { setShowUploadSheet(false); setTimeout(() => fileInputRef.current?.click(), 100); }}
                className="w-full py-4 rounded-2xl font-semibold text-base flex items-center justify-center gap-3"
                style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.85)", cursor: "pointer", border: "1px solid rgba(255,255,255,0.12)" }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
                </svg>
                Choose from Gallery
              </button>
              <button
                onClick={() => setShowUploadSheet(false)}
                className="w-full py-3 rounded-2xl text-sm"
                style={{ background: "transparent", color: "rgba(255,255,255,0.3)", cursor: "pointer", border: "none" }}
              >
                Cancel
              </button>
            </div>
          </div>
        </>
      )}

      {/* Settings Bottom Sheet */}
      {showSettings && (
        <>
          {/* Overlay */}
          <div
            onClick={() => setShowSettings(false)}
            style={{
              position: "fixed", inset: 0, zIndex: 40,
              background: "rgba(0,0,0,0.6)",
              backdropFilter: "blur(4px)",
            }}
          />
          {/* Sheet */}
          <div
            style={{
              position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 50,
              background: "#111a11",
              borderTop: "1px solid rgba(34,197,94,0.2)",
              borderRadius: "24px 24px 0 0",
              padding: "24px 20px 40px",
              maxWidth: "640px",
              margin: "0 auto",
            }}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-base font-bold" style={{ color: "#fff" }}>Landscaper Settings</h2>
              <button
                onClick={() => setShowSettings(false)}
                style={{ background: "rgba(255,255,255,0.08)", border: "none", color: "rgba(255,255,255,0.6)", borderRadius: "8px", width: "32px", height: "32px", cursor: "pointer", fontSize: "16px" }}
              >✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "rgba(255,255,255,0.55)" }}>Company Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Green Spaces Landscaping"
                  className="w-full rounded-xl px-4 py-3 text-sm outline-none"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    color: "#fff",
                  }}
                  onFocus={(e) => { e.target.style.borderColor = "rgba(34,197,94,0.5)"; }}
                  onBlur={(e) => { e.target.style.borderColor = "rgba(255,255,255,0.1)"; }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "rgba(255,255,255,0.55)" }}>Logo URL</label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://yoursite.com/logo.png"
                  className="w-full rounded-xl px-4 py-3 text-sm outline-none"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    color: "#fff",
                  }}
                  onFocus={(e) => { e.target.style.borderColor = "rgba(34,197,94,0.5)"; }}
                  onBlur={(e) => { e.target.style.borderColor = "rgba(255,255,255,0.1)"; }}
                />
                <p className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.3)" }}>Shown in the header when set</p>
              </div>
            </div>
            <button
              onClick={saveSettings}
              className="w-full mt-6 py-4 rounded-2xl font-bold text-sm"
              style={{ background: "#22c55e", color: "#0a1a0a", cursor: "pointer", fontSize: "15px" }}
            >
              Save Settings
            </button>
          </div>
        </>
      )}
    </main>
  );
}
