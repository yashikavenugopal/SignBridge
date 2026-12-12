import React, { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'signbridge_dialect';
const DEFAULT_DIALECT = 'Indian Sign Language (ISL)';

interface DialectContextValue {
  dialect: string;
  setDialect: (dialect: string) => void;
  speechRecognitionLang: string;
}

const DialectContext = createContext<DialectContextValue>({
  dialect: DEFAULT_DIALECT,
  setDialect: () => {},
  speechRecognitionLang: 'en-IN',
});

function getSpeechLangForDialect(dialect: string): string {
  const upper = dialect.toUpperCase();
  if (upper.includes('INDIAN') || upper.includes('(ISL)')) return 'en-IN';
  if (upper.includes('BRITISH') || upper.includes('BSL')) return 'en-GB';
  if (upper.includes('JAPANESE') || upper.includes('JSL')) return 'ja-JP';
  return 'en-US';
}

export const DialectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialect, setDialectState] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || DEFAULT_DIALECT;
    } catch {
      return DEFAULT_DIALECT;
    }
  });

  const setDialect = (next: string) => {
    setDialectState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        setDialectState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return (
    <DialectContext.Provider
      value={{
        dialect,
        setDialect,
        speechRecognitionLang: getSpeechLangForDialect(dialect),
      }}
    >
      {children}
    </DialectContext.Provider>
  );
};

export function useDialect(): DialectContextValue {
  return useContext(DialectContext);
}
