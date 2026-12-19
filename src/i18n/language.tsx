import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { en } from './en';
import { hr } from './hr';

type Language = 'en' | 'hr';
type Preferences = { lang: Language; setLang: (lang: Language) => void; t: typeof en };
const Context = createContext<Preferences | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>(() => {
    try {
      return localStorage.getItem('language') === 'hr' ? 'hr' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('language', lang);
    } catch {
      // The switch still works for the current page if storage is blocked.
    }
  }, [lang]);

  return (
    <Context.Provider value={{ lang, setLang, t: lang === 'hr' ? hr : en }}>
      {children}
    </Context.Provider>
  );
}

export function useLanguage() {
  const context = useContext(Context);
  if (!context) throw new Error('LanguageProvider is missing');
  return context;
}
