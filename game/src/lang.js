// Language selection: English is the competition build; ?lang=zh (or the
// single-file Chinese trial, which sets window.__EMBER_LANG) switches every
// string, including the riddle bank, to Chinese.
const langParams = new URLSearchParams(location.search);
export const LANG = (window.__EMBER_LANG || langParams.get('lang') || 'en') === 'zh' ? 'zh' : 'en';
export const ZH = LANG === 'zh';
