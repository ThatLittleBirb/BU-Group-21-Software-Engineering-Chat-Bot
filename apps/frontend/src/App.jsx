import { useEffect, useRef } from "react";
import { Routes, Route } from "react-router";
import Home from "./Home.jsx";
import ChatPage from "./ChatPage";
import Navbar from "./Navbar.jsx";

function BackgroundVideo() {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const SPEED = 0.5;
    let rafId = null;
    let reversing = false;
    let lastTimestamp = null;

    video.playbackRate = SPEED;

    const tick = (timestamp) => {
      if (video.duration) {
        if (!reversing) {
          if (video.currentTime >= video.duration - 0.05) {
            reversing = true;
            lastTimestamp = timestamp;
            video.pause();
          }
        } else if (!video.seeking && lastTimestamp !== null) {
          const dt = (timestamp - lastTimestamp) / 1000;
          if (dt >= 1 / 30) {
            const nextTime = video.currentTime - dt * SPEED;
            lastTimestamp = timestamp;
            if (nextTime <= 0.05) {
              video.currentTime = 0;
              reversing = false;
              lastTimestamp = null;
              video.playbackRate = SPEED;
              video.play().catch(() => {});
            } else {
              video.currentTime = nextTime;
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    video.play().catch(() => {});
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src="/background.mp4"
      muted
      playsInline
      autoPlay
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        objectFit: "cover",
        zIndex: -1,
        pointerEvents: "none",
      }}
    />
  );
}

export default function App() {
  return (
    <>
      <BackgroundVideo />
      <Routes>
        <Route index element={<Home />} />
        <Route path="/chat" element={<ChatPage />} />
      </Routes>
    </>
  );
}