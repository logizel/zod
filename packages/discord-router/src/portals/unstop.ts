import { PollCandidate } from './ctftime.js';
import { scrapeListing, type ListingSource } from './listing.js';

const SOURCE: ListingSource = {
  url: 'https://unstop.com/competitions',
  baseUrl: 'https://unstop.com',
  card: '.competition-card, .comp-card, article.competition',
  title: 'h3, h2, .title, .competition-title',
  snippet: '.description, .snippet, p',
};

/**
 * Unstop portal adapter (scrape mode).
 * Emits title+snippet from the listing page (D-03: zero full fetch before Scout pass).
 */
export async function list(opts?: { since?: Date }): Promise<PollCandidate[]> {
  return scrapeListing(SOURCE);
}
