import { Link } from "react-router";
import "./settings/SettingsPage.css";

const FONT_SIZE_OPTIONS = [
  { value: "regular", label: "Regular" },
  { value: "large", label: "Large" },
  { value: "extra-large", label: "Extra large" },
];

export default function SettingsPage({
  fontSize,
  onFontSizeChange,
  dyslexiaFont = false,
  onDyslexiaFontChange,
}) {
  return (
    <main className="settings-page">
      <h1 className="settings-page__title">Settings</h1>
      <fieldset className="settings-page__fieldset">
        <legend>Font size</legend>
        {FONT_SIZE_OPTIONS.map(({ value, label }) => (
          <label className="settings-page__option" key={value}>
            <input
              type="radio"
              name="font-size"
              value={value}
              checked={fontSize === value}
              onChange={() => onFontSizeChange(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="settings-page__fieldset">
        <legend>Reading &amp; font</legend>
        <label className="settings-page__option">
          <input
            type="checkbox"
            checked={Boolean(dyslexiaFont)}
            onChange={(event) => onDyslexiaFontChange?.(event.target.checked)}
          />
          Dyslexia-friendly font
        </label>
      </fieldset>
      <Link className="settings-page__back-link" to="/chat">
        Back to chat
      </Link>
    </main>
  );
}
