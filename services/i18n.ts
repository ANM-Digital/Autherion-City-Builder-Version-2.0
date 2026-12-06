import { useEffect, useState } from 'react';

export type Language = 'tr' | 'en';

const LANG_STORAGE_KEY = 'autherion_language';
const subscribers = new Set<() => void>();

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'tr';
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'tr';
}

let currentLanguage: Language = readInitialLanguage();

function syncDocumentMetadata(lang: Language) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title =
    lang === 'tr'
      ? 'AUTHERION - İzometrik Şehir Kurma Oyunu'
      : 'AUTHERION - Isometric City Builder';
}

if (typeof document !== 'undefined') {
  syncDocumentMetadata(currentLanguage);
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(lang: Language): void {
  if (currentLanguage === lang) return;
  currentLanguage = lang;
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    }
  } catch {
    // Ignore storage write errors
  }
  syncDocumentMetadata(lang);
  subscribers.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function pickLang<T>(lang: Language, trValue: T, enValue: T): T {
  return lang === 'tr' ? trValue : enValue;
}

export function useLanguage() {
  const [lang, setLangState] = useState<Language>(currentLanguage);

  useEffect(() => {
    const listener = () => setLangState(currentLanguage);
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }, []);

  const t = <T,>(trValue: T, enValue: T): T =>
    lang === 'tr' ? trValue : enValue;

  return {
    lang,
    setLang: setLanguage,
    toggleLang: () => setLanguage(lang === 'tr' ? 'en' : 'tr'),
    t,
  };
}
