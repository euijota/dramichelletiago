import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function translateSpeechError(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Permissão de microfone negada. Libere o microfone no navegador ou use o campo de comando rápido abaixo.";
    case "audio-capture":
      return "Nenhum microfone foi encontrado neste dispositivo.";
    case "network":
      return "Falha de rede ao conectar no reconhecimento de voz. Você pode usar o campo de comando rápido.";
    case "no-speech":
      return "Nenhuma fala detectada no momento.";
    case "aborted":
      return "";
    default:
      return `Erro no reconhecimento de voz (${code}).`;
  }
}

const FATAL_SPEECH_ERRORS = new Set(["not-allowed", "service-not-allowed", "audio-capture"]);

export interface UseOdontogramVoiceOptions {
  onFinalTranscript: (text: string, alternatives: string[]) => void;
  lang?: string;
}

export function useOdontogramVoice({
  onFinalTranscript,
  lang = "pt-BR",
}: UseOdontogramVoiceOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const shouldListenRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFinalRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const onFinalTranscriptRef = useRef(onFinalTranscript);

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    setIsSupported(getSpeechRecognitionCtor() !== null);
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    shouldListenRef.current = false;
    consecutiveErrorsRef.current = 0;
    clearRestartTimer();
    setInterimTranscript("");
    setIsListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore if already stopped
    }
  }, [clearRestartTimer]);

  const startRecognitionInstance = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        "Seu navegador não suporta ditado por voz. Use Chrome/Edge/App Desktop ou o campo de comando rápido abaixo.",
      );
      shouldListenRef.current = false;
      setIsListening(false);
      return;
    }

    clearRestartTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
    }

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setError(null);
      setIsListening(true);
      consecutiveErrorsRef.current = 0;
    };

    recognition.onresult = (event) => {
      let interim = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const primary = result[0]?.transcript?.trim() || "";
        if (!primary) continue;

        if (result.isFinal) {
          const now = Date.now();
          const isDuplicate =
            lastFinalRef.current.text === primary && now - lastFinalRef.current.at < 600;
          if (!isDuplicate) {
            lastFinalRef.current = { text: primary, at: now };
            const alternatives: string[] = [];
            for (let a = 1; a < result.length; a += 1) {
              const alt = result[a]?.transcript?.trim();
              if (alt) alternatives.push(alt);
            }
            onFinalTranscriptRef.current(primary, alternatives);
          }
          setInterimTranscript("");
        } else {
          interim = interim ? `${interim} ${primary}` : primary;
        }
      }

      if (interim) {
        setInterimTranscript(interim);
      }
    };

    recognition.onerror = (event) => {
      if (FATAL_SPEECH_ERRORS.has(event.error)) {
        shouldListenRef.current = false;
        setIsListening(false);
        setInterimTranscript("");
        setError(translateSpeechError(event.error));
        return;
      }

      if (event.error === "no-speech" || event.error === "aborted") {
        // Transient silence/abort: let onend handle restart smoothly
        return;
      }

      consecutiveErrorsRef.current += 1;
      const message = translateSpeechError(event.error);
      if (message) setError(message);

      if (consecutiveErrorsRef.current >= 3) {
        shouldListenRef.current = false;
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      setInterimTranscript("");
      if (shouldListenRef.current && consecutiveErrorsRef.current < 3) {
        restartTimerRef.current = setTimeout(() => {
          if (shouldListenRef.current) {
            startRecognitionInstance();
          }
        }, 180);
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      shouldListenRef.current = false;
      setIsListening(false);
      setError("Não foi possível iniciar o microfone. Tente novamente.");
    }
  }, [clearRestartTimer, lang]);

  const startListening = useCallback(() => {
    setError(null);
    consecutiveErrorsRef.current = 0;
    shouldListenRef.current = true;
    startRecognitionInstance();
  }, [startRecognitionInstance]);

  const toggleListening = useCallback(() => {
    if (shouldListenRef.current || isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  useEffect(() => {
    return () => {
      shouldListenRef.current = false;
      clearRestartTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, [clearRestartTimer]);

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    startListening,
    stopListening,
    toggleListening,
  };
}
