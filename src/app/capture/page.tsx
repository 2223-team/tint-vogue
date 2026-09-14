"use client";

import Image from "next/image";
import Navbar from "../../components/Navbar";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type FaceStatus = "no-face" | "too-far" | "not-centered" | "ready";

const STATUS_CONFIG = {
  "no-face":      { msg: "Arahkan wajah ke kamera",    color: "text-red-300" },
  "too-far":      { msg: "Dekati kamera",               color: "text-yellow-300" },
  "not-centered": { msg: "Pusatkan wajah di lingkaran", color: "text-yellow-300" },
  "ready":        { msg: "Posisi sempurna!",            color: "text-green-300" },
};

const GUIDES = [
  "Tarik rambut ke belakang",
  "Lepas kacamata dan hapus make up",
  "Menghadap ke kamera, ekspresi wajah netral",
  "Pastikan sekeliling tidak terlalu gelap, gunakan cahaya alami",
];

/* ─── Main Page ─────────────────────────────────────── */
export default function CapturePage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [status, setStatus] = useState<FaceStatus>("no-face");
  const [isLoadingCamera, setIsLoadingCamera] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  useEffect(() => {
    let detector: any;
    let intervalId: ReturnType<typeof setInterval>;
    let stream: MediaStream;

    async function init() {
      const vision = await import("@mediapipe/tasks-vision");
      const { FaceDetector, FilesetResolver } = vision;

      const filesetResolver = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm"
      );

      detector = await FaceDetector.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
        },
        runningMode: "VIDEO",
        minDetectionConfidence: 0.6,
      });

      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onplay = () => {
          setIsLoadingCamera(false);
          intervalId = setInterval(() => detect(detector), 100);
        };
      }
    }

    function detect(det: any) {
      if (!videoRef.current || !det) return;
      const video = videoRef.current;
      if (video.readyState < 2 || video.paused || video.ended) return;

      try {
        const result = det.detectForVideo(video, performance.now());
        const detections = result.detections;

        if (detections.length === 0) { setStatus("no-face"); return; }

        const face = detections[0].boundingBox!;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const faceArea = (face.width * face.height) / (vw * vh);

        if (faceArea < 0.1) {
          setStatus("too-far");
        } else {
          const cx = face.originX + face.width / 2;
          const cy = face.originY + face.height / 2;
          const centered =
            Math.abs(cx - vw / 2) < vw * 0.2 &&
            Math.abs(cy - vh / 2) < vh * 0.2;
          setStatus(centered ? "ready" : "not-centered");
        }
      } catch (e) {
        console.warn("Frame detection skipped:", e);
      }
    }

    init();
    return () => {
      clearInterval(intervalId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function handleCapture() {
    if (status !== "ready" || !videoRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const video = videoRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d")!;
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      if (!blob) return;
      setCapturedBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
    }, "image/jpeg");
  }

  function handleRetake() {
    setPreviewUrl(null);
    setCapturedBlob(null);
  }

  async function handleAnalyze() {
    if (!capturedBlob) return;

    try {
      const formData = new FormData();
      formData.append("image", capturedBlob, "capture.jpg");

      const res = await fetch("https://tint-vogue-production-ac12.up.railway.app/predict", {
      // const res = await fetch("http://localhost:8000/predict", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error("Gagal menganalisis");

      const data = await res.json();
      sessionStorage.setItem("previewUrl", URL.createObjectURL(capturedBlob));
      sessionStorage.setItem("analyzeResult", JSON.stringify(data));
      router.push("/result");
    } catch (err) {
      console.error(err);
      alert("Terjadi kesalahan saat menganalisis. Coba lagi.");
    }
  }

  return (
    <main className="relative min-h-screen w-full overflow-hidden">
      <Image
        src="/bg-hero.webp"
        alt="Background"
        fill
        priority
        quality={90}
        className="object-cover object-[center_60%]"
        sizes="100vw"
      />
      <div className="absolute inset-0 bg-white/5" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar />

        {/*
          Mobile  : flex-col  → card stack vertikal (panduan → kamera → preview)
          Desktop : flex-row  → card berdampingan horizontal
        */}
        <section className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center justify-start sm:justify-center gap-4 px-4 sm:px-6 py-6 overflow-y-auto">

          {/* ── Panel 1: Panduan ── */}
          <div className="
            w-full sm:flex-1 sm:max-w-xs
            rounded-3xl border border-white/30 bg-white/10 backdrop-blur-sm
            p-5 sm:p-6 flex flex-col sm:h-96
          ">
            <h2 className="text-white font-bold tracking-widest text-sm mb-3">
              AMBIL SELFIE
            </h2>
            <p className="text-white/80 text-sm mb-3">
              Untuk analisis yang sempurna, silakan ikuti panduan berikut
            </p>
            <ul className="space-y-2">
              {GUIDES.map((guide, i) => (
                <li key={i} className="flex items-start gap-2 text-white/80 text-sm">
                  <span className="mt-0.5 text-white">•</span>
                  {guide}
                </li>
              ))}
            </ul>
          </div>

          {/* ── Panel 2: Kamera ── */}
          <div className="
            w-full sm:flex-1 sm:max-w-sm
            h-72 sm:h-96
            rounded-3xl border border-white/30 bg-white/10 backdrop-blur-sm
            overflow-hidden relative
          ">
            {isLoadingCamera && (
              <div className="absolute inset-0 flex items-center justify-center z-10 bg-black/20">
                <p className="text-white/70 text-sm">Memuat kamera...</p>
              </div>
            )}

            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />

            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div
                className={`w-32 h-44 sm:w-40 sm:h-52 rounded-full border-4 transition-colors duration-300
                  ${status === "ready"
                    ? "border-green-400 shadow-[0_0_12px_rgba(74,222,128,0.5)]"
                    : "border-white/50"
                  }`}
              />
            </div>

            <div className="absolute bottom-0 inset-x-0 flex flex-col items-center gap-2 pb-4 pt-8 bg-gradient-to-t from-black/50 to-transparent">
              <p className={`text-xs font-medium ${STATUS_CONFIG[status].color}`}>
                {STATUS_CONFIG[status].msg}
              </p>
              <button
                onClick={handleCapture}
                disabled={status !== "ready"}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-4 transition-all duration-200
                  ${status === "ready"
                    ? "border-white bg-white/30 hover:bg-white/50"
                    : "border-white/30 bg-white/10 opacity-40 cursor-not-allowed"
                  }`}
              />
            </div>

            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* ── Panel 3: Preview ── */}
          <div className="
            w-full sm:flex-1 sm:max-w-xs
            h-72 sm:h-96
            rounded-3xl border border-white/30 bg-white/10 backdrop-blur-sm
            overflow-hidden relative flex flex-col items-center justify-center
          ">

            {previewUrl ? (
              <>
                <div className="relative w-full h-full">
                  <Image src={previewUrl} alt="Preview foto" fill className="object-cover" />
                </div>
                <div className="absolute bottom-0 inset-x-0 flex gap-2 p-4 bg-gradient-to-t from-black/60 to-transparent justify-center">
                  <button
                    onClick={handleRetake}
                    className="px-4 py-2 rounded-full text-xs font-medium text-white border border-white/50 bg-white/10 hover:bg-white/20 transition-all"
                  >
                    Ulangi
                  </button>
                  <button
                    onClick={handleAnalyze}
                    className="px-4 py-2 rounded-full text-xs font-bold text-white border-2 border-white bg-white/20 hover:bg-white/30 transition-all"
                  >
                    Analisis →
                  </button>
                </div>
              </>
            ) : (
              <p className="text-white/40 text-sm">Foto akan muncul di sini</p>
            )}
          </div>

        </section>
      </div>
    </main>
  );
}
