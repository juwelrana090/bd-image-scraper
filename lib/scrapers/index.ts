import { BaseScraper } from "./BaseScraper";
import { ProthomAloScraper } from "./ProthomAloScraper";
import { DailyStarScraper } from "./DailyStarScraper";
import { BDNews24Scraper } from "./BDNews24Scraper";
import { BanglaTribuneScraper } from "./BanglaTribuneScraper";
import { JugantorScraper } from "./JugantorScraper";
import { BingImagesScraper } from "./BingImagesScraper";
import { DuckDuckGoScraper } from "./DuckDuckGoScraper";
import { GoogleImagesScraper } from "./GoogleImagesScraper";
import { WikimediaScraper } from "./WikimediaScraper";
import { OpenverseScraper } from "./OpenverseScraper";
import { PexelsScraper } from "./PexelsScraper";
import { PixabayScraper } from "./PixabayScraper";
import { UnsplashScraper } from "./UnsplashScraper";

export { BaseScraper };

type ScraperConstructor = new () => BaseScraper;

export const scraperRegistry: Record<string, ScraperConstructor> = {
  prothomalo: ProthomAloScraper,
  dailystar: DailyStarScraper,
  bdnews24: BDNews24Scraper,
  banglatribune: BanglaTribuneScraper,
  jugantor: JugantorScraper,
  bing: BingImagesScraper,
  duckduckgo: DuckDuckGoScraper,
  google: GoogleImagesScraper,
  wikimedia: WikimediaScraper,
  openverse: OpenverseScraper,
  pexels: PexelsScraper,
  pixabay: PixabayScraper,
  unsplash: UnsplashScraper,
};

export function createScraper(key: string): BaseScraper {
  const Ctor = scraperRegistry[key];
  if (!Ctor) throw new Error(`Unknown scraper: "${key}"`);
  return new Ctor();
}
