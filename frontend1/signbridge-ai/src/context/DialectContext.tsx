import React, { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'signbridge_dialect';
const DEFAULT_DIALECT = 'Indian Sign Language (ISL)';

interface DialectContextValue {
  dialect: string;
  setDialect: (dialect: string) => void;
  speechRecognitionLang: string;
  voiceLang: string;
}

const DialectContext = createContext<DialectContextValue>({
  dialect: DEFAULT_DIALECT,
  setDialect: () => {},
  speechRecognitionLang: 'en-IN',
  voiceLang: 'en-IN',
});

function normalizeDialectName(raw: string): string {
  if (raw === 'International Sign (ISL)') {
    return 'International Sign (IS)';
  }
  return raw;
}

function getSpeechLangForDialect(dialect: string): string {
  const upper = dialect.toUpperCase();
  if (upper.includes('INDIAN') || (upper.includes('ISL') && !upper.includes('INTERNATIONAL'))) {
    return 'en-IN';
  }
  if (upper.includes('BRITISH') || upper.includes('BSL')) return 'en-GB';
  if (upper.includes('JAPANESE') || upper.includes('JSL')) return 'ja-JP';
  return 'en-US';
}

export const DialectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialect, setDialectState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? normalizeDialectName(saved) : DEFAULT_DIALECT;
    } catch {
      return DEFAULT_DIALECT;
    }
  });

  const setDialect = (next: string) => {
    const clean = normalizeDialectName(next);
    setDialectState(clean);
    try {
      localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        setDialectState(normalizeDialectName(e.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const speechLang = getSpeechLangForDialect(dialect);

  return (
    <DialectContext.Provider
      value={{
        dialect,
        setDialect,
        speechRecognitionLang: speechLang,
        voiceLang: speechLang,
      }}
    >
      {children}
    </DialectContext.Provider>
  );
};

export function useDialect(): DialectContextValue {
  return useContext(DialectContext);
}
