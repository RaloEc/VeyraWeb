export type TextCaseMode = 'sentence' | 'lower' | 'upper' | 'title' | 'toggle';

export const TEXT_CASE_OPTIONS: Array<{
  mode: TextCaseMode;
  label: string;
}> = [
  { mode: 'sentence', label: 'Tipo oración.' },
  { mode: 'lower', label: 'minúscula' },
  { mode: 'upper', label: 'MAYÚSCULAS' },
  { mode: 'title', label: 'Poner En Mayúsculas Cada Palabra' },
  { mode: 'toggle', label: 'aLTERNAR mAYÚSCULAS y mINÚSCULAS' },
];

export function transformTextCase(
  text: string,
  mode: TextCaseMode,
  state?: { sentenceStart: boolean; wordStart: boolean }
): string {
  switch (mode) {
    case 'lower':
      return text.toLocaleLowerCase('es');
    case 'upper':
      return text.toLocaleUpperCase('es');
    case 'toggle': {
      let out = '';
      for (const ch of text) {
        const lower = ch.toLocaleLowerCase('es');
        const upper = ch.toLocaleUpperCase('es');
        out += ch === lower ? upper : lower;
      }
      return out;
    }
    case 'title': {
      let wordStart = state ? state.wordStart : true;
      let out = '';
      for (const ch of text) {
        if (/\p{L}/u.test(ch)) {
          out += wordStart ? ch.toLocaleUpperCase('es') : ch.toLocaleLowerCase('es');
          wordStart = false;
        } else {
          out += ch;
          wordStart = !/\p{N}/u.test(ch);
        }
      }
      if (state) state.wordStart = wordStart;
      return out;
    }
    case 'sentence': {
      let sentenceStart = state ? state.sentenceStart : true;
      let out = '';
      for (const ch of text) {
        if (/\p{L}/u.test(ch)) {
          out += sentenceStart ? ch.toLocaleUpperCase('es') : ch.toLocaleLowerCase('es');
          sentenceStart = false;
        } else {
          out += ch;
          if (ch === '.' || ch === '!' || ch === '?' || ch === '\n') {
            sentenceStart = true;
          }
        }
      }
      if (state) state.sentenceStart = sentenceStart;
      return out;
    }
  }
}
