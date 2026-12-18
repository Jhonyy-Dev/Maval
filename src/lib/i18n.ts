/* Site language: English by default (maval.tech/), Spanish at maval.tech/es/ or when the visitor picks it.
   The choice is remembered on this device and the address follows it, so each language has its own URL for Google. */
import { useSyncExternalStore } from 'react';
import { store } from './store';

export type Lang = 'en' | 'es';

const onEsPath = () => /^\/es(\/|$)/.test(location.pathname);
let lang: Lang = onEsPath() || new URLSearchParams(location.search).get('lang') === 'es' || store.get<string>('maval-lang', 'en') === 'es' ? 'es' : 'en';
const subs = new Set<() => void>();

/* Same as the pages scripts/seo.mjs writes for / and /es/. */
const TITLES: Record<Lang, string> = {
  en: 'Maval Tech | Web Development, Custom Software & AI Chatbots in New York',
  es: 'Maval Tech | Desarrollo Web, Software a Medida y Chatbots con IA',
};
const DESC: Record<Lang, string> = {
  en: 'Maval Tech is a software development company in Manhattan, New York. We build websites, web systems, AI chatbots, custom software and e-commerce for businesses worldwide. Book a free 30-minute consultation.',
  es: 'Maval Tech es una empresa de desarrollo de software en Manhattan, Nueva York. Creamos páginas web, sistemas web, chatbots con IA, software a medida y tiendas online para negocios de todo el mundo, en español e inglés. Agenda una consulta gratis de 30 minutos.',
};

function apply() {
  document.documentElement.lang = lang;
  document.title = TITLES[lang];
  document.querySelector('meta[name="description"]')?.setAttribute('content', DESC[lang]);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', lang === 'es' ? 'https://maval.tech/es/' : 'https://maval.tech/');
  // Keep the address in step with the language (only on the home page, not on other paths).
  const home = location.pathname === '/' || location.pathname === '/index.html' || onEsPath();
  if (home) {
    const q = new URLSearchParams(location.search); q.delete('lang');
    const path = lang === 'es' ? '/es/' : '/';
    const url = path + (q.toString() ? '?' + q : '') + location.hash;
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url);
  }
}
apply();

export const getLang = () => lang;

export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  store.set('maval-lang', next);
  apply();
  subs.forEach((f) => f());
}

/** English and Spanish text, picked by the current language (for event handlers and non-React code). */
export const tr = (en: string, es: string) => (lang === 'es' ? es : en);

/** Re-renders the component when the language changes. */
export function useLang(): Lang {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getLang, getLang);
}

/** Text helper bound to the current language: t('English', 'Español'). */
export function useT() {
  const l = useLang();
  return (en: string, es: string) => (l === 'es' ? es : en);
}
