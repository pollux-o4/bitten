import { NOTE_TRANSLATIONS_KO } from './ko';
import { DictionaryNoteTranslator, LocaleNoteTranslator } from './translator';

export { NOTE_TRANSLATIONS_KO } from './ko';
export { DictionaryNoteTranslator, IdentityNoteTranslator, LocaleNoteTranslator } from './translator';
export { hashNoteText, type NoteTranslator, normalizeNoteText } from './types';

export const defaultNoteTranslator = new LocaleNoteTranslator({
  ko: new DictionaryNoteTranslator(NOTE_TRANSLATIONS_KO),
});
