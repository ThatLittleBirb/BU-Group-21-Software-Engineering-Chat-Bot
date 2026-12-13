import { useState } from "react";
import { Routes, Route, useNavigate } from "react-router";
import ChatPage from "./ChatPage";
import SettingsPage from "./SettingsPage.jsx";
import "./App.css";

const FONT_SIZE_STORAGE_KEY = "app.fontSize";
const FONT_SIZE_VALUES = ["regular", "large", "extra-large"];

function getInitialFontSize() {
  const storedFontSize = localStorage.getItem(FONT_SIZE_STORAGE_KEY);
  return FONT_SIZE_VALUES.includes(storedFontSize) ? storedFontSize : "regular";
}

function BackgroundScene() {
  return (
    <>
      <img
        src="/sea-background.webp"
        alt=""
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
          objectFit: "cover",
          objectPosition: "center center",
          zIndex: -2,
          pointerEvents: "none",
        }}
      />
      <img
        src="/ship-deck.png"
        alt=""
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
          objectFit: "cover",
          objectPosition: "center bottom",
          zIndex: -1,
          pointerEvents: "none",
        }}
      />
    </>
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
      <BackgroundScene />
      <div className="app-shell" data-font-size={fontSize}>
        <Routes>
          <Route
            index
            element={<ChatPage onSettingsClick={() => navigate("/settings")} />}
          />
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