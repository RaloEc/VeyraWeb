import React, { createContext, useContext } from 'react';
import { useTheme } from '../../../theme/ThemeProvider';

/**
 * Provides the effective dark-paper state of the active note sheet.
 * A4 sheets are always white (effectiveDark = false), while infinite sheets
 * follow the user's `notePaperMode` / app theme setting.
 */
const NoteSheetThemeContext = createContext<boolean | null>(null);

export const NoteSheetThemeProvider: React.FC<{
  effectiveDark: boolean;
  children: React.ReactNode;
}> = ({ effectiveDark, children }) => (
  <NoteSheetThemeContext.Provider value={effectiveDark}>
    {children}
  </NoteSheetThemeContext.Provider>
);

export function useNoteSheetDark(): boolean {
  const ctx = useContext(NoteSheetThemeContext);
  const { isPaperLight, isPaperDark, isDark } = useTheme();
  if (ctx !== null) return ctx;
  return isPaperLight ? false : isPaperDark ? true : isDark;
}
