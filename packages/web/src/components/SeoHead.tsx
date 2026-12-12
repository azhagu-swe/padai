import React, { useEffect } from 'react';
import { getSiteUrl, type SeoLocale } from '@/seo/catalog';

export interface HreflangAlternate {
  hreflang: string;
  path: string;
}

export interface SeoHeadProps {
  title: string;
  description: string;
  canonicalPath: string;
  locale: SeoLocale;
  ogType?: 'website' | 'article';
  alternates?: HreflangAlternate[];
  mdMirrorPath?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, attrs: Record<string, string>): HTMLLinkElement {
  const selectorParts = Object.entries(attrs)
    .filter(([k]) => k !== 'href')
    .map(([k, v]) => `[${k}="${v}"]`)
    .join('');
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]${selectorParts}`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    document.head.appendChild(el);
  } else {
    el.setAttribute('href', attrs.href);
  }
  return el;
}

export const SeoHead: React.FC<SeoHeadProps> = ({
  title,
  description,
  canonicalPath,
  locale,
  ogType = 'website',
  alternates,
  mdMirrorPath,
  jsonLd,
}) => {
  useEffect(() => {
    const siteUrl = getSiteUrl();
    const canonicalUrl = `${siteUrl}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
    const ogImageUrl = `${siteUrl}/og-image.svg`;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', ogImageUrl);
    upsertMeta('property', 'og:site_name', 'PadAI — படை');
    upsertMeta('property', 'og:locale', locale === 'ta' ? 'ta_IN' : 'en_US');
    upsertMeta('property', 'og:locale:alternate', locale === 'ta' ? 'en_US' : 'ta_IN');
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', ogImageUrl);

    upsertLink('canonical', { href: canonicalUrl });

    // Replace managed alternate links cleanly
    document.head
      .querySelectorAll('link[data-padai-seo-alt="true"]')
      .forEach((node) => node.remove());

    if (alternates) {
      for (const alt of alternates) {
        const link = document.createElement('link');
        link.setAttribute('rel', 'alternate');
        link.setAttribute('hreflang', alt.hreflang);
        link.setAttribute(
          'href',
          `${siteUrl}${alt.path.startsWith('/') ? alt.path : `/${alt.path}`}`,
        );
        link.setAttribute('data-padai-seo-alt', 'true');
        document.head.appendChild(link);
      }
    }

    if (mdMirrorPath) {
      const mdLink = document.createElement('link');
      mdLink.setAttribute('rel', 'alternate');
      mdLink.setAttribute('type', 'text/markdown');
      mdLink.setAttribute(
        'href',
        `${siteUrl}${mdMirrorPath.startsWith('/') ? mdMirrorPath : `/${mdMirrorPath}`}`,
      );
      mdLink.setAttribute('data-padai-seo-alt', 'true');
      document.head.appendChild(mdLink);
    }

    let ldScript = document.head.querySelector<HTMLScriptElement>(
      'script[type="application/ld+json"][data-padai-seo="true"]',
    );
    if (jsonLd) {
      if (!ldScript) {
        ldScript = document.createElement('script');
        ldScript.type = 'application/ld+json';
        ldScript.setAttribute('data-padai-seo', 'true');
        document.head.appendChild(ldScript);
      }
      ldScript.textContent = JSON.stringify(jsonLd);
    } else if (ldScript) {
      ldScript.remove();
    }
  }, [title, description, canonicalPath, locale, ogType, alternates, mdMirrorPath, jsonLd]);

  return null;
};
