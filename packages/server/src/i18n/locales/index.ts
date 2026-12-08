import { en } from './en.js';
import { ta } from './ta.js';
import type { ServerDictionary, ServerLocale, ServerLocaleMeta } from '../types.js';

export const SERVER_LOCALES: ServerLocaleMeta[] = [
  { id: 'en', label: 'English', nativeLabel: 'English' },
  { id: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

export const SERVER_DICTIONARIES: Record<ServerLocale, Partial<ServerDictionary> | ServerDictionary> = {
  en,
  ta,
};
