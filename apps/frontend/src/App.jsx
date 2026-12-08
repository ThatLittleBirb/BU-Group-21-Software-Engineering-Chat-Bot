import { useEffect, useRef, useState } from "react";
import { Routes, Route, useNavigate } from "react-router";
import Home from "./Home.jsx";
import ChatPage from "./ChatPage";
import SettingsPage from "./SettingsPage.jsx";
import "./App.css";

const FONT_SIZE_STORAGE_KEY = "app.fontSize";
const FONT_SIZE_VALUES = ["regular", "large", "extra-large"];

function getInitialFontSize() {
  const storedFontSize = localStorage.getItem(FONT_SIZE_STORAGE_KEY);
  return FONT_SIZE_VALUES.includes(storedFontSize) ? storedFontSize : "regular";
}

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
  const navigate = useNavigate();
  const [fontSize, setFontSize] = useState(getInitialFontSize);

  function handleFontSizeChange(value) {
    localStorage.setItem(FONT_SIZE_STORAGE_KEY, value);
    setFontSize(value);
  }

  return (
    <>
      <BackgroundVideo />
      <div className="app-shell" data-font-size={fontSize}>
        <Routes>
          <Route index element={<Home />} />
          <Route
            path="/chat"
            element={<ChatPage onSettingsClick={() => navigate("/settings")} />}
          />
          <Route
            path="/settings"
            element={
              <SettingsPage
                fontSize={fontSize}
                onFontSizeChange={handleFontSizeChange}
              />
            }
          />
        </Routes>
      </div>
    </>
  );
}