import { PollCandidate } from './ctftime.js';
import { scrapeListing, type ListingSource } from './listing.js';

const SOURCE: ListingSource = {
  url: 'https://devpost.com/hackathons',
  baseUrl: 'https://devpost.com',
  card: '.hackathon, .challenge-card, article.hackathon',
  title: 'h3, h2, .title, .challenge-title',
  snippet: '.description, .snippet, p',
};

/**
 * Devpost portal adapter (scrape mode).
 * Emits title+snippet from the listing page (D-03: zero full fetch before Scout pass).
 */
export async function list(opts?: { since?: Date }): Promise<PollCandidate[]> {
  return scrapeListing(SOURCE);
}
