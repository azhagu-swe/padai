import catalogData from './catalog.json';
import type { DocChapterSlug, DocLanguageId } from '@/types/padai';

export type SeoLocale = 'en' | 'ta';

export interface EntityRef {
  '@type': 'Thing';
  name: string;
  sameAs: string;
}

export interface GlossaryItem {
  term: string;
  definition: string;
}

export interface RouteSeoMeta {
  title: Record<SeoLocale, string>;
  description: Record<SeoLocale, string>;
  enPath: string;
  taPath: string;
  mdPath: string;
  breadcrumbName: Record<SeoLocale, string>;
}

export interface DocChapterSeoMeta {
  title: Record<DocLanguageId, string>;
  description: Record<DocLanguageId, string>;
  tldr: Record<DocLanguageId, string>;
  about: EntityRef[];
}

export const WIKIDATA_ENTITIES = catalogData.wikidata as Record<
  keyof typeof catalogData.wikidata,
  EntityRef
>;

export const GLOSSARY_DEFINITIONS = catalogData.glossary as Record<SeoLocale, GlossaryItem[]>;

export const ROUTE_SEO = catalogData.routes as Record<
  'workspace' | 'agents' | 'skills' | 'prompts' | 'keys' | 'docs',
  RouteSeoMeta
>;

export const DOC_CHAPTER_SEO: Record<DocChapterSlug, DocChapterSeoMeta> = {
  '01-USER-GUIDE': {
    title: catalogData.chapters['01-USER-GUIDE'].title,
    description: catalogData.chapters['01-USER-GUIDE'].description,
    tldr: catalogData.chapters['01-USER-GUIDE'].tldr,
    about: catalogData.chapters['01-USER-GUIDE'].aboutKeys.map(
      (k) => WIKIDATA_ENTITIES[k as keyof typeof WIKIDATA_ENTITIES],
    ),
  },
  '02-DEVELOPER-GUIDE': {
    title: catalogData.chapters['02-DEVELOPER-GUIDE'].title,
    description: catalogData.chapters['02-DEVELOPER-GUIDE'].description,
    tldr: catalogData.chapters['02-DEVELOPER-GUIDE'].tldr,
    about: catalogData.chapters['02-DEVELOPER-GUIDE'].aboutKeys.map(
      (k) => WIKIDATA_ENTITIES[k as keyof typeof WIKIDATA_ENTITIES],
    ),
  },
  '03-API-AND-DATA-REFERENCE': {
    title: catalogData.chapters['03-API-AND-DATA-REFERENCE'].title,
    description: catalogData.chapters['03-API-AND-DATA-REFERENCE'].description,
    tldr: catalogData.chapters['03-API-AND-DATA-REFERENCE'].tldr,
    about: catalogData.chapters['03-API-AND-DATA-REFERENCE'].aboutKeys.map(
      (k) => WIKIDATA_ENTITIES[k as keyof typeof WIKIDATA_ENTITIES],
    ),
  },
  '04-CONTRIBUTING-AND-TROUBLESHOOTING': {
    title: catalogData.chapters['04-CONTRIBUTING-AND-TROUBLESHOOTING'].title,
    description: catalogData.chapters['04-CONTRIBUTING-AND-TROUBLESHOOTING'].description,
    tldr: catalogData.chapters['04-CONTRIBUTING-AND-TROUBLESHOOTING'].tldr,
    about: catalogData.chapters['04-CONTRIBUTING-AND-TROUBLESHOOTING'].aboutKeys.map(
      (k) => WIKIDATA_ENTITIES[k as keyof typeof WIKIDATA_ENTITIES],
    ),
  },
};

export function getSiteUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined'
      ? ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL ??
        '')
      : '';
  const raw = (envUrl || 'https://padai.dev').trim();
  return raw.replace(/\/+$/, '');
}
