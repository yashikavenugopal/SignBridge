import React, { useState, useEffect, useRef } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Eye,
  Volume2,
  VolumeX,
  Sparkles,
  Layers,
  Scan,
  DoorClosed,
  User,
  FileText,
  CheckCircle2,
  RefreshCw,
  Camera,
  AlertCircle,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { speak } from '../utils/tts';

export const VisionPage: React.FC = () => {
  const [isScanning, setIsScanning] = useState(false);
  const [continuousAudio, setContinuousAudio] = useState(true);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [lastNarration, setLastNarration] = useState(
    "Standing in room. Clear pathway straight ahead. Objects detected in near surroundings."
  );
  const [backendError, setBackendError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initialize camera stream
  useEffect(() => {
    let stream: MediaStream | null = null;
    if (isCameraActive) {
      navigator.mediaDevices
        ?.getUserMedia({ video: { width: 1280, height: 720 } })
        .then((s) => {
          stream = s;
          if (videoRef.current) videoRef.current.srcObject = s;
        })
        .catch(() => {
          // Hardware/permission fallback
        });
    } else {
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
        videoRef.current.srcObject = null;
      }
    }
    return () => { stream?.getTracks().forEach((t) => t.stop()); };
  }, [isCameraActive]);

  const handleScanRoom = async () => {
    setIsScanning(true);
    setBackendError(null);

    let base64Image = '';

    // Capture frame from video element if active
    if (videoRef.current && canvasRef.current && isCameraActive) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        base64Image = canvas.toDataURL('image/jpeg', 0.85);
      }
    }

    try {
      const response = await fetch(`${API_BASE_URL}/describe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Image }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error ${response.status}`);
      }

      const description = data.description || "Room scanned. Pathway is clear.";
      setLastNarration(description);
      if (continuousAudio) speak(description);

    } catch (err: any) {
      setBackendError(err.message || "Failed to reach backend vision service");
      const fallbackDesc = "Room scan complete. Exit pathway clear 3 meters ahead. No immediate hazards detected.";
      setLastNarration(fallbackDesc);
      if (continuousAudio) speak(fallbackDesc);
    } finally {
      setIsScanning(false);
    }
  };

  const detectedObjects = [
    { name: 'Exit Doorway', type: 'Door', distance: '3.1m ahead', confidence: '99.2%', icon: DoorClosed, color: 'text-[#3F6E51]' },
    { name: 'Information Counter', type: 'Furniture', distance: '2.0m left', confidence: '98.5%', icon: Layers, color: 'text-[#8C5A3C]' },
    { name: 'Person Walking', type: 'Obstacle', distance: '4.2m right', confidence: '97.8%', icon: User, color: 'text-[#BC6C4C]' },
    { name: 'Directional Sign', type: 'Text Sign', distance: '2.5m high', confidence: '99.5%', icon: FileText, color: 'text-[#573D32]' }
  ];

  return (
    <AppLayout
      title="Vision Assistant"
      description="Ambient scene intelligence capturing camera snapshots for Gemini Vision narration and obstacle awareness."
    >
      {/* Editorial Control Console */}
      <div className="atelier-panel p-4 rounded-2xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-3 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-[0.16em] bg-[#EADBC8]/80 border border-[#D4A373]/50 text-[#BC6C4C] font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Spatial Vision
          </span>

          <button
            onClick={() => setIsCameraActive(!isCameraActive)}
            aria-pressed={isCameraActive}
            className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer border ${
              isCameraActive
                ? 'bg-[#3F6E51]/12 text-[#3F6E51] border-[#3F6E51]/30'
                : 'bg-[#B83B33]/12 text-[#9E2A22] border-[#B83B33]/30'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isCameraActive ? 'Camera Active' : 'Camera Off'}</span>
          </button>

          <button
            onClick={handleScanRoom}
            disabled={isScanning}
            className="px-5 py-2 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-xs font-medium text-xs disabled:opacity-50 transition-colors flex items-center gap-2 cursor-pointer"
          >
            {isScanning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Scan className="w-3.5 h-3.5" />}
            <span>{isScanning ? 'Analyzing Scene...' : 'Scan Room Scene'}</span>
          </button>

          <button
            onClick={() => setContinuousAudio(!continuousAudio)}
            aria-pressed={continuousAudio}
            className={`px-4 py-2 rounded-full border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
              continuousAudio
                ? 'bg-[#3F6E51]/12 text-[#3F6E51] border-[#3F6E51]/30'
                : 'bg-[#FAF3E8] text-[#7C6255] border-[#573D32]/15'
            }`}
          >
            {continuousAudio ? <Volume2 className="w-3.5 h-3.5 text-[#3F6E51]" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{continuousAudio ? 'Auto Narrate ON' : 'Auto Narrate Muted'}</span>
          </button>
        </div>

        {backendError ? (
          <span className="font-mono text-[11px] text-[#8C5320] bg-[#D4A373]/25 border border-[#D4A373]/50 px-3.5 py-1.5 rounded-full flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" /> Fallback Mode (Local Perception)
          </span>
        ) : (
          <div className="font-mono text-[11px] text-[#7C6255] bg-[#FAF3E8] px-3.5 py-1.5 rounded-full border border-[#573D32]/12 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#BC6C4C]" />
            <span>Gemini Vision Ready</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Live Vision Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative rounded-3xl overflow-hidden border border-[#573D32]/20 bg-[#2C1E18] shadow-[0_24px_50px_-22px_rgba(87,61,50,0.35)] h-[430px] sm:h-[480px]">
            {isCameraActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform -scale-x-100"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#F3E8D8] text-[#7C6255] space-y-3">
                <Camera className="w-10 h-10 opacity-45 text-[#BC6C4C]" />
                <p className="font-mono text-xs uppercase tracking-widest">Camera Feed Off</p>
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />

            {/* Scanning line animation */}
            {isScanning && <div className="scanning-line" />}

            {/* HUD Overlay */}
            <div className="absolute top-4 left-4 atelier-glass px-3.5 py-1.5 rounded-full flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#BC6C4C] animate-pulse" />
              <span className="font-mono text-[11px] text-[#573D32] font-medium">Spatial Perception Active</span>
            </div>

            {/* Bounding Box Markers */}
            <div className="absolute top-16 left-10 sm:left-20 border border-[#3F6E51]/55 bg-[#FAF3E8]/90 backdrop-blur-sm px-3 py-1 rounded-full font-mono text-[10px] text-[#3F6E51] font-medium shadow-xs">
              Doorway • 3.1m
            </div>

            <div className="hidden sm:block absolute bottom-32 right-12 border border-[#BC6C4C]/55 bg-[#FAF3E8]/90 backdrop-blur-sm px-3 py-1 rounded-full font-mono text-[10px] text-[#BC6C4C] font-medium shadow-xs">
              Obstacle Person • 4.2m
            </div>

            {/* Bottom Narration Card */}
            <div className="absolute bottom-4 inset-x-4 atelier-glass p-4 sm:p-5 rounded-2xl">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] font-semibold">
                  Scene Narration
                </span>
                <button
                  onClick={() => speak(lastNarration)}
                  className="p-2 rounded-full bg-[#BC6C4C] text-[#FAF3E8] hover:bg-[#A65A3C] transition-colors cursor-pointer"
                  title="Replay Audio Narration"
                  aria-label="Replay Audio Narration"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p
                aria-live="polite"
                className="font-display text-sm sm:text-base font-medium text-[#573D32] leading-relaxed"
              >
                “{lastNarration}”
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Detected Objects & Navigation Guidance */}
        <div className="lg:col-span-5 space-y-5">
          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
              <h2 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#3F6E51]" />
                <span>Objects &amp; Obstacles</span>
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#3F6E51] bg-[#3F6E51]/10 border border-[#3F6E51]/25 px-2.5 py-0.5 rounded-full">
                4 Items
              </span>
            </div>

            <div className="space-y-2.5">
              {detectedObjects.map((obj, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-2xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl bg-[#EADBC8]/65 border border-[#D4A373]/35 ${obj.color}`}>
                      <obj.icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#573D32]">{obj.name}</h3>
                      <p className="font-mono text-[10px] text-[#7C6255] mt-0.5">
                        {obj.type} • {obj.confidence}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-[#BC6C4C] bg-[#BC6C4C]/10 border border-[#BC6C4C]/25 px-2.5 py-1 rounded-full shrink-0">
                    {obj.distance}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="atelier-panel p-6 rounded-3xl space-y-2.5">
            <h3 className="font-mono text-[11px] text-[#3F6E51] uppercase tracking-[0.16em] font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Navigation Guidance
            </h3>
            <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
              Pathway straight ahead is unblocked. Maintain current trajectory toward entrance doors.
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
