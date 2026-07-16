import { BaseScraper }          from './BaseScraper';
import { ProthomAloScraper }    from './ProthomAloScraper';
import { DailyStarScraper }     from './DailyStarScraper';
import { BDNews24Scraper }      from './BDNews24Scraper';
import { BanglaTribuneScraper } from './BanglaTribuneScraper';
import { JugantorScraper }      from './JugantorScraper';

export { BaseScraper };

// ─── Registry ────────────────────────────────────────────────────────────────

type ScraperConstructor = new () => BaseScraper;

/**
 * Registry: CLI key → Scraper constructor.
 * Add a new site here to auto-register it with the CLI.
 */
export const scraperRegistry: Record<string, ScraperConstructor> = {
  prothomalo:    ProthomAloScraper,
  dailystar:     DailyStarScraper,
  bdnews24:      BDNews24Scraper,
  banglatribune: BanglaTribuneScraper,
  jugantor:      JugantorScraper,
};

// ─── Factory ─────────────────────────────────────────────────────────────────

/**
 * Instantiate a scraper by its registry key.
 * @throws {Error} if the key is not registered
 */
export function createScraper(key: string): BaseScraper {
  const Ctor = scraperRegistry[key];
  if (!Ctor) {
    throw new Error(
      `Unknown scraper "${key}". Available: ${Object.keys(scraperRegistry).join(', ')}`,
    );
  }
  return new Ctor();
}
