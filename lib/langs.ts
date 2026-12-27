// The languages of the site. The first part of the real page address is the language (app/[lang]); proxy.ts adds it from this cookie,
// so visitors only ever see /maps. A new language = one line here, one in lib/words.ts and its file in messages/
export const LANGS = {
  en: { name: "English", locale: "en-US" },
  ar: { name: "العربية", locale: "ar-u-nu-latn-ca-gregory", rtl: true }, // 0-9 as in the game
  es: { name: "Español", locale: "es-419" },
  ko: { name: "한국어", locale: "ko-KR" },
  ja: { name: "日本語", locale: "ja-JP" },
  tr: { name: "Türkçe", locale: "tr-TR" },
  pt: { name: "Português", locale: "pt-BR" },
} as const satisfies Record<string, { name: string; locale: string; rtl?: true }>;
export type Lang = keyof typeof LANGS;
export const LANG_COOKIE = "oz-lang";
export const isLang = (v: string | undefined): v is Lang => !!v && Object.hasOwn(LANGS, v);
