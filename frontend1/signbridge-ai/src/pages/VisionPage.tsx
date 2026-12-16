import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Eye,
  Volume2,
  VolumeX,
  Sparkles,
  Scan,
  Navigation,
  Square,
  ShieldAlert,
  Camera,
  CameraOff,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Compass,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { speak, cancelSpeech } from '../utils/tts';

type LanePosition = 'left' | 'centre' | 'right';
type LaneStatus = 'clear' | 'caution' | 'blocked' | 'uncertain';
type UrgencyLevel = 'clear' | 'advisory' | 'warning' | 'critical';

interface DetectionItem {
  id: string;
  label: string;
  category: string;
  confidence: number;
  bbox: [number, number, number, number];
  position: LanePosition;
  proximity: 'immediate' | 'nearby' | 'ahead' | 'farther away';
  source: 'coco_ssd' | 'structural_cv' | string;
}

interface LaneInfo {
  status: LaneStatus;
  free_space_score: number;
  has_close_obstacle: boolean;
  blocked_by: string[];
}

interface NavigationDecision {
  instruction: string;
  action: string;
  urgency: UrgencyLevel;
  recommended_direction: string | null;
  scene_uncertain: boolean;
  uncertainty_reason: string | null;
}

interface NavigationResponse {
  detections: DetectionItem[];
  lanes: Record<LanePosition, LaneInfo>;
  navigation: NavigationDecision;
  frame_quality?: {
    brightness?: number;
    contrast?: number;
    sharpness?: number;
    width?: number;
    height?: number;
  };
  safety_disclaimer?: string;
}

const DEFAULT_LANES: Record<LanePosition, LaneInfo> = {
  left: { status: 'uncertain', free_space_score: 0, has_close_obstacle: false, blocked_by: [] },
  centre: { status: 'uncertain', free_space_score: 0, has_close_obstacle: false, blocked_by: [] },
  right: { status: 'uncertain', free_space_score: 0, has_close_obstacle: false, blocked_by: [] },
};

const DEFAULT_SAFETY_DISCLAIMER =
  'Experimental vision navigation aid. Single-camera detection cannot measure exact distances or guarantee ground safety, and must never replace a white cane, guide dog, or established mobility aid.';

const SAMPLE_INTERVAL_MS = 700;
const CAPTURE_WIDTH = 320;
const CAPTURE_HEIGHT = 240;

export const VisionPage: React.FC = () => {
  const [isNavigating, setIsNavigating] = useState(false);
  const [isScanningOnce, setIsScanningOnce] = useState(false);
  const [isDescribingScene, setIsDescribingScene] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [detectorStatus, setDetectorStatus] = useState<'checking' | 'ready' | 'offline'>('checking');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);
  const [videoAspectRatio, setVideoAspectRatio] = useState<number>(4 / 3);

  const [detections, setDetections] = useState<DetectionItem[]>([]);
  const [lanes, setLanes] = useState<Record<LanePosition, LaneInfo>>(DEFAULT_LANES);
  const [navigation, setNavigation] = useState<NavigationDecision>({
    instruction: 'Start Navigation or capture a single frame to analyse obstacles ahead.',
    action: 'idle',
    urgency: 'advisory',
    recommended_direction: null,
    scene_uncertain: false,
    uncertainty_reason: null,
  });
  const [safetyDisclaimer, setSafetyDisclaimer] = useState<string>(DEFAULT_SAFETY_DISCLAIMER);
  const [geminiSummary, setGeminiSummary] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastSpokenRef = useRef<{ text: string; timeMs: number; urgency: UrgencyLevel | '' }>({
    text: '',
    timeMs: 0,
    urgency: '',
  });

  // Check backend vision detector readiness
  const checkVisionStatus = useCallback(async () => {
    setDetectorStatus('checking');
    try {
      const res = await fetch(`${API_BASE_URL}/vision/status`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.safety_disclaimer) {
        setSafetyDisclaimer(data.safety_disclaimer);
      }
      setDetectorStatus('ready');
      setBackendError(null);
    } catch {
      setDetectorStatus('offline');
      setBackendError(
        `Unable to reach the Vision Assistant backend at ${API_BASE_URL}. Please start the Python server.`
      );
    }
  }, []);

  useEffect(() => {
    checkVisionStatus();
  }, [checkVisionStatus]);

  // Manage live camera stream (unflipped forward view)
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    const startCamera = async () => {
      if (!isCameraActive) {
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is not supported in this browser or requires HTTPS/localhost.');
        return;
      }

      setCameraError(null);
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings to use Vision Assistant.'
            : 'Unable to access camera feed. Check that a camera is connected and not in use by another app.';
        setCameraError(msg);
        setIsNavigating(false);
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isCameraActive]);

  // Stop speech cleanly on unmount or mute
  useEffect(() => {
    if (!voiceEnabled) {
      cancelSpeech();
    }
  }, [voiceEnabled]);

  useEffect(() => {
    return () => {
      cancelSpeech();
    };
  }, []);

  const maybeSpeakInstruction = useCallback(
    (decision: NavigationDecision, forceSpeak = false) => {
      if (!voiceEnabled || !decision.instruction) return;

      const now = Date.now();
      const prev = lastSpokenRef.current;
      const elapsed = now - prev.timeMs;
      const isSameText = prev.text === decision.instruction;
      const isCritical = decision.urgency === 'critical';

      if (forceSpeak) {
        speak(decision.instruction, 1.05, 1.0, true);
        lastSpokenRef.current = { text: decision.instruction, timeMs: now, urgency: decision.urgency };
        return;
      }

      if (isCritical) {
        const shouldSpeakCritical =
          (!isSameText && elapsed >= 1800) ||
          (isSameText && elapsed >= 6500) ||
          (prev.urgency !== 'critical' && elapsed >= 1000);
        if (shouldSpeakCritical) {
          speak(decision.instruction, 1.08, 1.0, true);
          lastSpokenRef.current = { text: decision.instruction, timeMs: now, urgency: decision.urgency };
        }
        return;
      }

      if (!isSameText) {
        if (elapsed >= 3200) {
          speak(decision.instruction, 1.04, 1.0, true);
          lastSpokenRef.current = { text: decision.instruction, timeMs: now, urgency: decision.urgency };
        }
        return;
      }

      // Avoid repeating "Path appears clear ahead." continuously when nothing changes
      if (decision.urgency !== 'clear' && elapsed >= 11000) {
        speak(decision.instruction, 1.04, 1.0, false);
        lastSpokenRef.current = { text: decision.instruction, timeMs: now, urgency: decision.urgency };
      }
    },
    [voiceEnabled]
  );

  const captureFrameBlob = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || !isCameraActive || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement('canvas');
    }
    const canvas = captureCanvasRef.current;
    canvas.width = CAPTURE_WIDTH;
    canvas.height = CAPTURE_HEIGHT;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, CAPTURE_WIDTH, CAPTURE_HEIGHT);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.72);
    });
  }, [isCameraActive]);

  const runNavigationFrame = useCallback(
    async (forceSpeak = false) => {
      if (inFlightRef.current) return;
      const video = videoRef.current;
      if (!forceSpeak && video && video.currentTime === lastVideoTimeRef.current) {
        return;
      }

      const frameBlob = await captureFrameBlob();
      if (!frameBlob) return;
      if (video) lastVideoTimeRef.current = video.currentTime;

      inFlightRef.current = true;
      try {
        const formData = new FormData();
        formData.append('file', frameBlob, 'frame.jpg');
        const res = await fetch(`${API_BASE_URL}/vision/navigate`, {
          method: 'POST',
          body: formData,
        });

        const data: NavigationResponse & { error?: string } = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Navigation request failed (${res.status})`);
        }

        setBackendError(null);
        setDetectorStatus('ready');
        setDetections(Array.isArray(data.detections) ? data.detections : []);
        if (data.lanes) {
          setLanes(data.lanes);
        }
        if (data.navigation) {
          setNavigation(data.navigation);
          maybeSpeakInstruction(data.navigation, forceSpeak);
        }
        if (data.safety_disclaimer) {
          setSafetyDisclaimer(data.safety_disclaimer);
        }
        setLastUpdatedLabel(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Vision backend connection failed';
        setBackendError(msg);
        setDetectorStatus('offline');
      } finally {
        inFlightRef.current = false;
      }
    },
    [captureFrameBlob, maybeSpeakInstruction]
  );

  // Real-time navigation polling loop when active
  useEffect(() => {
    if (!isNavigating || !isCameraActive || cameraError) {
      return;
    }

    runNavigationFrame(true);
    const timerId = window.setInterval(() => {
      runNavigationFrame(false);
    }, SAMPLE_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isNavigating, isCameraActive, cameraError, runNavigationFrame]);

  const handleToggleNavigation = () => {
    if (!isCameraActive || cameraError) return;
    if (isNavigating) {
      setIsNavigating(false);
      cancelSpeech();
    } else {
      lastSpokenRef.current = { text: '', timeMs: 0, urgency: '' };
      setIsNavigating(true);
    }
  };

  const handleScanSingleFrame = async () => {
    if (!isCameraActive || cameraError) return;
    setIsScanningOnce(true);
    await runNavigationFrame(true);
    setIsScanningOnce(false);
  };

  const handleGeminiSceneSummary = async () => {
    const frameBlob = await captureFrameBlob();
    if (!frameBlob) {
      setBackendError('Camera frame is not ready yet. Turn on the camera first.');
      return;
    }

    setIsDescribingScene(true);
    try {
      const formData = new FormData();
      formData.append('file', frameBlob, 'scene.jpg');
      const res = await fetch(`${API_BASE_URL}/describe`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Describe failed (${res.status})`);
      }
      const caption = data.caption || data.description || 'No scene summary returned.';
      setGeminiSummary(caption);
      setBackendError(null);
      if (voiceEnabled && !isNavigating) {
        speak(caption, 1.0, 1.0, true);
      }
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Scene summary unavailable');
    } finally {
      setIsDescribingScene(false);
    }
  };

  const getLaneBadgeStyles = (status: LaneStatus) => {
    switch (status) {
      case 'clear':
        return {
          bg: 'bg-[#344E41]/10',
          border: 'border-[#344E41]/30',
          text: 'text-[#344E41]',
          dot: 'bg-[#344E41]',
          label: 'Clear',
        };
      case 'caution':
        return {
          bg: 'bg-[#BC6C4C]/12',
          border: 'border-[#BC6C4C]/35',
          text: 'text-[#A05235]',
          dot: 'bg-[#BC6C4C]',
          label: 'Caution',
        };
      case 'blocked':
        return {
          bg: 'bg-[#B83B33]/12',
          border: 'border-[#B83B33]/35',
          text: 'text-[#9E2A22]',
          dot: 'bg-[#B83B33]',
          label: 'Blocked',
        };
      default:
        return {
          bg: 'bg-[#7C6255]/10',
          border: 'border-[#7C6255]/30',
          text: 'text-[#7C6255]',
          dot: 'bg-[#7C6255]',
          label: 'Uncertain',
        };
    }
  };

  const getUrgencyCardStyles = (urgency: UrgencyLevel) => {
    switch (urgency) {
      case 'critical':
        return 'bg-[#B83B33]/12 border-[#B83B33]/40 text-[#9E2A22]';
      case 'warning':
        return 'bg-[#BC6C4C]/14 border-[#BC6C4C]/40 text-[#8F4327]';
      case 'clear':
        return 'bg-[#344E41]/12 border-[#344E41]/35 text-[#344E41]';
      default:
        return 'bg-[#FAF3E8] border-[#D4A373]/40 text-[#573D32]';
    }
  };

  const getBoxColor = (det: DetectionItem) => {
    if (det.proximity === 'immediate' || (det.position === 'centre' && det.proximity === 'nearby')) {
      return { border: '#B83B33', badgeBg: '#B83B33', labelText: '#FAF3E8' };
    }
    if (det.proximity === 'nearby' || det.source === 'structural_cv') {
      return { border: '#BC6C4C', badgeBg: '#BC6C4C', labelText: '#FAF3E8' };
    }
    return { border: '#D4A373', badgeBg: '#573D32', labelText: '#FAF3E8' };
  };

  return (
    <AppLayout
      title="Vision Assistant"
      description="Real-time local obstacle detection, walkable corridor estimation, and voice navigation cues."
    >
      <div className="space-y-5">
        {/* Experimental Safety Notice */}
        <div
          role="note"
          className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-[#EADBC8]/85 border border-[#BC6C4C]/35 text-[#573D32] shadow-sm"
        >
          <ShieldAlert className="w-5 h-5 text-[#9E2A22] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <span className="font-bold uppercase tracking-wider text-[#9E2A22] mr-2">
              Experimental Assistive Aid:
            </span>
            <span>{safetyDisclaimer}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Live Camera, Lane Overlay & Real Detections */}
          <div className="lg:col-span-7 flex flex-col space-y-4">
            <div className="atelier-panel rounded-3xl p-2.5 sm:p-3 border border-[#D4A373]/25">
              {/* Unmirrored Camera Viewport sized to exact video aspect ratio for 1:1 bbox overlay */}
              <div className="w-full rounded-[1.5rem] bg-[#2C1E18] flex items-center justify-center overflow-hidden border border-[#573D32]/20 shadow-inner p-1">
                <div
                  className="relative w-full max-h-[460px] rounded-[1.25rem] overflow-hidden bg-[#1F1511]"
                  style={{ aspectRatio: `${videoAspectRatio}` }}
                >
                  {isCameraActive && !cameraError ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={(e) => {
                        const vid = e.currentTarget;
                        if (vid.videoWidth && vid.videoHeight) {
                          setVideoAspectRatio(vid.videoWidth / vid.videoHeight);
                        }
                      }}
                      className="w-full h-full object-fill"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[#EADBC8]">
                      <CameraOff className="w-10 h-10 mb-3 text-[#D4A373]" />
                      <p className="text-sm font-semibold text-[#FAF3E8] mb-1">
                        {cameraError ? 'Camera Unavailable' : 'Camera Paused'}
                      </p>
                      <p className="text-xs text-[#EADBC8]/80 max-w-sm">
                        {cameraError || 'Turn on the camera to resume real-time obstacle detection.'}
                      </p>
                    </div>
                  )}

                  {/* Subtle 3-Lane Corridor Grid (Left 0-35%, Centre 35-65%, Right 65-100%) */}
                  {isCameraActive && !cameraError && (
                    <div className="absolute inset-0 pointer-events-none">
                      <div
                        className="absolute inset-y-0 border-r border-dashed border-[#FAF3E8]/30"
                        style={{ left: '35%' }}
                      />
                      <div
                        className="absolute inset-y-0 border-r border-dashed border-[#FAF3E8]/30"
                        style={{ left: '65%' }}
                      />

                      {/* Lane Header Pills (35% / 30% / 35% matching _LANES boundaries) */}
                      <div
                        className="absolute top-3 inset-x-3 grid gap-1.5 text-[10px] font-bold uppercase tracking-wider"
                        style={{ gridTemplateColumns: '35fr 30fr 35fr' }}
                      >
                        {(['left', 'centre', 'right'] as const).map((key) => {
                          const lane = lanes[key];
                          const badge =
                            lane.status === 'blocked'
                              ? 'bg-[#B83B33]/85 text-[#FAF3E8]'
                              : lane.status === 'caution'
                              ? 'bg-[#BC6C4C]/85 text-[#FAF3E8]'
                              : lane.status === 'clear'
                              ? 'bg-[#344E41]/85 text-[#FAF3E8]'
                              : 'bg-[#573D32]/75 text-[#EADBC8]';
                          return (
                            <div
                              key={key}
                              className={`flex items-center justify-center py-1 px-2 rounded-full backdrop-blur-sm ${badge}`}
                            >
                              {key}: {lane.status}
                            </div>
                          );
                        })}
                      </div>

                      {/* Real Bounding Boxes from Backend CV Model */}
                      {detections.map((det) => {
                        const [x1, y1, x2, y2] = det.bbox;
                        const leftPct = Math.max(0, Math.min(100, x1 * 100));
                        const topPct = Math.max(0, Math.min(100, y1 * 100));
                        const widthPct = Math.max(2, Math.min(100 - leftPct, (x2 - x1) * 100));
                        const heightPct = Math.max(2, Math.min(100 - topPct, (y2 - y1) * 100));
                        const colors = getBoxColor(det);

                        return (
                          <div
                            key={det.id}
                            className="absolute rounded-lg transition-all duration-150"
                            style={{
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                              border: `2px solid ${colors.border}`,
                              boxShadow: '0 0 0 1px rgba(44,30,24,0.35)',
                            }}
                          >
                            <div
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-br-md rounded-tl-md text-[10px] font-bold tracking-wide whitespace-nowrap shadow-sm"
                              style={{
                                backgroundColor: colors.badgeBg,
                                color: colors.labelText,
                              }}
                            >
                              <span className="capitalize">{det.label}</span>
                              <span>·</span>
                              <span>{det.proximity}</span>
                              <span>({Math.round(det.confidence * 100)}%)</span>
                            </div>
                          </div>
                        );
                      })}

                      {/* Scanning Sweep when actively navigating */}
                      {isNavigating && <div className="scanning-line" />}
                    </div>
                  )}

                  {/* Bottom HUD Bar */}
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                    <div className="atelier-glass px-3 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold text-[#573D32]">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isNavigating
                            ? 'bg-[#344E41] animate-pulse'
                            : detectorStatus === 'offline'
                            ? 'bg-[#B83B33]'
                            : 'bg-[#D4A373]'
                        }`}
                      />
                      <span>
                        {isNavigating
                          ? 'Live Navigation Active'
                          : detectorStatus === 'offline'
                          ? 'Backend Offline'
                          : 'Detector Ready (Paused)'}
                      </span>
                    </div>

                    <div className="atelier-glass px-3 py-1.5 rounded-full text-[11px] font-semibold text-[#573D32] flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-[#BC6C4C]" />
                      <span>Voice: {voiceEnabled ? 'On' : 'Muted'}</span>
                      {lastUpdatedLabel && <span className="text-[#7C6255]">· {lastUpdatedLabel}</span>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Navigation Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3.5 px-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleToggleNavigation}
                    disabled={!isCameraActive || !!cameraError}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm transition-all shadow-sm disabled:opacity-50 ${
                      isNavigating
                        ? 'bg-[#9E2A22] hover:bg-[#822019] text-[#FAF3E8]'
                        : 'bg-[#BC6C4C] hover:bg-[#A05235] text-[#FAF3E8]'
                    }`}
                  >
                    {isNavigating ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        <span>Stop Navigation</span>
                      </>
                    ) : (
                      <>
                        <Navigation className="w-4 h-4" />
                        <span>Start Navigation</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleScanSingleFrame}
                    disabled={isScanningOnce || !isCameraActive || !!cameraError}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-full font-medium text-sm bg-[#EADBC8] hover:bg-[#DEC8AD] text-[#573D32] border border-[#D4A373]/30 transition-all disabled:opacity-50"
                  >
                    {isScanningOnce ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-[#BC6C4C]" />
                    ) : (
                      <Scan className="w-4 h-4 text-[#BC6C4C]" />
                    )}
                    <span>Check Frame</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGeminiSceneSummary}
                    disabled={isDescribingScene || !isCameraActive || !!cameraError}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-full font-medium text-sm bg-[#FAF3E8] hover:bg-[#EADBC8] text-[#573D32] border border-[#D4A373]/40 transition-all disabled:opacity-50"
                    title="Optional on-demand scene description using Gemini"
                  >
                    {isDescribingScene ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-[#BC6C4C]" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-[#BC6C4C]" />
                    )}
                    <span>Scene Summary</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((v) => !v)}
                    aria-pressed={voiceEnabled}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all border ${
                      voiceEnabled
                        ? 'bg-[#344E41] text-[#FAF3E8] border-[#344E41]'
                        : 'bg-[#FAF3E8] text-[#7C6255] border-[#D4A373]/40 hover:bg-[#EADBC8]'
                    }`}
                  >
                    {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    <span>{voiceEnabled ? 'Voice On' : 'Voice Muted'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isCameraActive) {
                        setIsNavigating(false);
                        cancelSpeech();
                      }
                      setIsCameraActive((c) => !c);
                    }}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all border ${
                      isCameraActive
                        ? 'bg-[#EADBC8] text-[#573D32] border-[#D4A373]/30 hover:bg-[#DEC8AD]'
                        : 'bg-[#BC6C4C] text-[#FAF3E8] border-[#BC6C4C]'
                    }`}
                  >
                    {isCameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                    <span>{isCameraActive ? 'Camera On' : 'Camera Off'}</span>
                  </button>
                </div>
              </div>
            </div>

            {backendError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/30 text-[#9E2A22] text-xs font-medium"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{backendError}</span>
                </div>
                <button
                  type="button"
                  onClick={checkVisionStatus}
                  className="px-3 py-1 rounded-full bg-[#9E2A22] text-[#FAF3E8] font-semibold shrink-0 hover:bg-[#822019]"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Right 5 Columns: Navigation Instruction, Lane Status & Obstacles */}
          <div className="lg:col-span-5 flex flex-col space-y-4">
            {/* Primary Directional Instruction */}
            <div className="atelier-panel rounded-3xl p-5 border border-[#D4A373]/25">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#BC6C4C]" />
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#7C6255]">
                    Navigation Guidance
                  </h3>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${getUrgencyCardStyles(
                    navigation.urgency
                  )}`}
                >
                  {navigation.urgency}
                </span>
              </div>

              <div
                aria-live={navigation.urgency === 'critical' ? 'assertive' : 'polite'}
                className={`p-4 rounded-2xl border ${getUrgencyCardStyles(navigation.urgency)}`}
              >
                <p className="text-base sm:text-lg font-semibold leading-snug">
                  {navigation.instruction}
                </p>
                {navigation.uncertainty_reason && (
                  <p className="mt-2 text-xs opacity-90 flex items-start gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{navigation.uncertainty_reason}</span>
                  </p>
                )}
              </div>

              {/* Left / Centre / Right Walkable Path Estimation */}
              <div className="mt-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#7C6255]">
                    Corridor & Free-Space Analysis
                  </span>
                  {navigation.recommended_direction && (
                    <span className="text-xs font-semibold text-[#344E41]">
                      Clearer side: <span className="capitalize">{navigation.recommended_direction}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {(['left', 'centre', 'right'] as LanePosition[]).map((laneKey) => {
                    const lane = lanes[laneKey] || DEFAULT_LANES[laneKey];
                    const style = getLaneBadgeStyles(lane.status);
                    const pct = Math.round((lane.free_space_score || 0) * 100);

                    return (
                      <div
                        key={laneKey}
                        className={`p-3 rounded-2xl border ${style.bg} ${style.border} transition-colors`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#573D32]">
                            {laneKey}
                          </span>
                          <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                        </div>
                        <p className={`text-sm font-bold ${style.text}`}>{style.label}</p>
                        <p className="text-[11px] text-[#7C6255] mt-0.5">Free est. {pct}%</p>
                        {lane.blocked_by && lane.blocked_by.length > 0 && (
                          <p className="text-[10px] font-medium text-[#573D32] mt-1 truncate capitalize">
                            {lane.blocked_by.slice(0, 2).join(', ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Real Detected Obstacles */}
            <div className="atelier-panel rounded-3xl p-5 border border-[#D4A373]/25">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#BC6C4C]" />
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#7C6255]">
                    Detected Obstacles ({detections.length})
                  </h3>
                </div>
                <span className="text-[11px] text-[#7C6255]">Qualitative proximity only</span>
              </div>

              {detections.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#EADBC8]/45 border border-[#D4A373]/25 text-xs text-[#7C6255] flex items-center gap-2.5">
                  {navigation.scene_uncertain ? (
                    <>
                      <HelpCircle className="w-4 h-4 text-[#9E2A22] shrink-0" />
                      <span>
                        No objects confirmed because camera visibility is low or uncertain. Move slowly and rely on your mobility aid.
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#344E41] shrink-0" />
                      <span>
                        No confirmed obstacles in the latest analysed frame. Check lane status above before stepping forward.
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {detections.map((det) => {
                    const isUrgent =
                      det.proximity === 'immediate' ||
                      (det.position === 'centre' && det.proximity === 'nearby');
                    return (
                      <div
                        key={det.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#EADBC8]/55 border border-[#D4A373]/25"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              isUrgent ? 'bg-[#B83B33]' : 'bg-[#BC6C4C]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#573D32] capitalize truncate">
                              {det.label}
                            </p>
                            <p className="text-[11px] text-[#7C6255]">
                              Position: <span className="font-semibold capitalize">{det.position}</span> ·{' '}
                              <span className="capitalize">{det.proximity}</span>
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FAF3E8] text-[#573D32] border border-[#D4A373]/30">
                            {Math.round(det.confidence * 100)}%
                          </span>
                          <p className="text-[10px] text-[#7C6255] mt-0.5">
                            {det.source === 'structural_cv' ? 'Path Edge' : 'CV Model'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Optional On-Demand Gemini Scene Summary */}
            {geminiSummary && (
              <div className="atelier-panel p-4 bg-[#EADBC8]/70 border border-[#D4A373]/30">
                <div className="flex items-center gap-2 mb-1.5">
                  <Sparkles className="w-4 h-4 text-[#BC6C4C]" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#573D32]">
                    On-Demand Scene Summary (Gemini)
                  </h4>
                </div>
                <p className="text-xs leading-relaxed text-[#573D32]">{geminiSummary}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
