import { PollCandidate } from './ctftime.js';
import { scrapeListing, type ListingSource } from './listing.js';

const SOURCE: ListingSource = {
  url: 'https://lu.ma/events',
  baseUrl: 'https://lu.ma',
  card: '.event-card, .listing-item, article.event',
  title: 'h3, h2, .title, .event-title',
  snippet: '.description, .snippet, p',
};

/**
 * Luma portal adapter (scrape mode).
 * Emits title+snippet from the listing page (D-03: zero full fetch before Scout pass).
 */
export async function list(opts?: { since?: Date }): Promise<PollCandidate[]> {
  return scrapeListing(SOURCE);
}
