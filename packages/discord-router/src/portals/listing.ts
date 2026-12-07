import { load } from 'cheerio';
import { fetchViaBrowser } from '@zod/browser';
import { PollCandidate } from './ctftime.js';

/**
 * Per-portal listing config. Every scraper-mode adapter is a listing page plus
 * a handful of selectors, so the parsing/absolutizing logic lives here once.
 */
export interface ListingSource {
  /** Listing page URL fetched through the shared browser. */
  url: string;
  /** Origin used to absolutize relative card links. */
  baseUrl: string;
  /** Card container selector(s), comma-joined. */
  card: string;
  /** Title selector within a card. */
  title: string;
  /** Snippet selector within a card. */
  snippet: string;
}

/** Parse a listing page into candidates (no fetch — exported for tests/reuse). */
export function parseListing(html: string, source: ListingSource): PollCandidate[] {
  const $ = load(html);
  const candidates: PollCandidate[] = [];

  $(source.card).each((_, el) => {
    const $el = $(el);
    const title = $el.find(source.title).first().text().trim();
    const snippet = $el.find(source.snippet).first().text().trim();
    const href = $el.find('a').first().attr('href') || '';
    if (!title || !href) return;
    candidates.push({ url: new URL(href, source.baseUrl).href, title, snippet });
  });

  return candidates;
}

/**
 * Scrape one portal listing through the shared browser.
 * Emits title+snippet only (D-03: zero full fetch before the Scout pass).
 */
export async function scrapeListing(source: ListingSource): Promise<PollCandidate[]> {
  const html = await fetchViaBrowser(source.url);
  return parseListing(html, source);
}
