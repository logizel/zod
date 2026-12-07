import { PollCandidate } from './ctftime.js';
import { scrapeListing, type ListingSource } from './listing.js';

const SOURCE: ListingSource = {
  url: 'https://devfolio.co/hackathons',
  baseUrl: 'https://devfolio.co',
  card: '.hackathon-card, .event-card, article.hackathon',
  title: 'h3, h2, .title, .hackathon-title',
  snippet: '.description, .snippet, p',
};

/**
 * Devfolio portal adapter (scrape mode).
 * Emits title+snippet from the listing page (D-03: zero full fetch before Scout pass).
 */
export async function list(opts?: { since?: Date }): Promise<PollCandidate[]> {
  return scrapeListing(SOURCE);
}
