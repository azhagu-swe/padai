import { en } from './en';
import { ta } from './ta';
import type { LocaleMeta, SupportedLocale, TranslationDictionary } from '../types';

export const LOCALE_LIST: LocaleMeta[] = [
  {
    id: 'en',
    label: 'English',
    nativeLabel: 'English',
    shortLabel: 'EN',
    description: 'International English UI',
  },
  {
    id: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    shortLabel: 'தமிழ்',
    description: 'தமிழ் இடைமுகம்',
  },
];

export const DICTIONARIES: Record<SupportedLocale, Partial<TranslationDictionary> | TranslationDictionary> = {
  en,
  ta,
};
