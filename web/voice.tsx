import { useState, useEffect, useRef } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
type Recognition = {
  lang: string;
  onstart: () => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  start: () => void;
  abort: () => void;
};
type Engine = new () => Recognition;
export function speak(answer: string) {
  if (
    sessionStorage.speak !== "on" ||
    !window.speechSynthesis ||
    !window.SpeechSynthesisUtterance
  )
    return;
  try {
    const line = new SpeechSynthesisUtterance(answer);
    line.lang = sessionStorage.speechLanguage || "en-IN";
    speechSynthesis.cancel();
    speechSynthesis.speak(line);
  } catch {
    sessionStorage.speak = "off";
  }
}
export function Voice({
  set,
  busy,
}: {
  set: (value: string) => void;
  busy: boolean;
}) {
  const [open, toggle] = useState(false),
    [listening, listen] = useState(false),
    [status, say] = useState(""),
    [lang, language] = useState(sessionStorage.speechLanguage || "en-IN"),
    [audio, sound] = useState(sessionStorage.speak === "on");
  const ref = useRef<Recognition | null>(null);
  const browser = window as Window & {
    SpeechRecognition?: Engine;
    webkitSpeechRecognition?: Engine;
  };
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  function stop() {
    const engine = ref.current;
    ref.current = null;
    engine?.abort();
    listen(false);
  }
  useEffect(
    () => () => {
      const engine = ref.current;
      ref.current = null;
      engine?.abort();
    },
    [],
  );
  function start() {
    if (!Speech) return;
    try {
      window.speechSynthesis?.cancel();
      const engine = new Speech();
      ref.current = engine;
      engine.lang = lang;
      engine.onstart = () => {
        if (ref.current === engine) say("Listening…");
      };
      engine.onresult = (e) => {
        if (ref.current !== engine) return;
        const message = e.results[0]?.[0]?.transcript?.trim();
        if (!message || message.length > 500) {
          say("Try a shorter message or type instead.");
          return;
        }
        set(message);
        say("Edit the transcript, then tap Send.");
      };
      engine.onerror = (e) => {
        if (ref.current === engine)
          say("Microphone unavailable (" + e.error + "). Type instead.");
      };
      engine.onend = () => {
        if (ref.current === engine) {
          ref.current = null;
          listen(false);
          say((s) =>
            s === "Listening…" || s === "Starting…"
              ? "No speech detected. Try again."
              : s,
          );
        }
      };
      listen(true);
      say("Starting…");
      engine.start();
    } catch {
      stop();
      say("Can’t start microphone. Type instead.");
    }
  }
  return (
    <>
      <button
        type="button"
        className="talk"
        aria-label="Voice controls"
        aria-expanded={open}
        onClick={() => {
          stop();
          say("");
          toggle(!open);
        }}
      >
        <Mic size={19} />
      </button>
      {open && (
        <div className="voiceBox">
          <select
            aria-label="Speech language"
            disabled={listening}
            value={lang}
            onChange={(e) => {
              language(e.target.value);
              sessionStorage.speechLanguage = e.target.value;
            }}
          >
            <option value="en-IN">English</option>
            <option value="hi-IN">हिन्दी</option>
          </select>
          {Speech && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (listening) {
                  stop();
                  say("Stopped");
                } else start();
              }}
            >
              {listening ? <MicOff /> : <Mic />}
              {listening ? "Stop" : "Record"}
            </button>
          )}
          {window.speechSynthesis && (
            <button
              type="button"
              aria-pressed={audio}
              onClick={() => {
                speechSynthesis.cancel();
                sessionStorage.speak = audio ? "off" : "on";
                sound(!audio);
              }}
            >
              {audio ? <Volume2 /> : <VolumeX />}Read replies
            </button>
          )}
          <small role="status">
            {Speech
              ? status ||
                "Browser speech services may process audio remotely. Tap Record to begin."
              : "Speech input unavailable. Use the text box."}
          </small>
        </div>
      )}
    </>
  );
}
