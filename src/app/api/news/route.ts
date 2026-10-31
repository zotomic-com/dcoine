import { NextResponse } from "next/server";

interface CleanArticle {
  id: string;
  title: string;
  link: string;
  source: string;
  published: string;
  category: string;
  snippet: string;
}

const FALLBACK_ARTICLES: CleanArticle[] = [
  {
    id: "fb-1",
    title: "Bitcoin Surges Past Key Resistance as Global Mining Hashrate Hits Record High",
    link: "https://news.google.com/search?q=bitcoin",
    source: "CryptoTelemetry",
    published: "2026-10-29T16:45:00.000Z",
    category: "Bitcoin",
    snippet: "Decentralized mining networks report a 14% surge in active node participation following network upgrades.",
  },
  {
    id: "fb-2",
    title: "Ethereum Layer 2 Gas Fees Plummet 90% After Protocol Scaling Deployment",
    link: "https://news.google.com/search?q=ethereum",
    source: "Decentral Insider",
    published: "2026-10-29T16:15:00.000Z",
    category: "Ethereum",
    snippet: "Rollup throughput reached new milestones today as staking validators verify cross-chain state proofs.",
  },
  {
    id: "fb-3",
    title: "D Coin Protocol Unveils Proof of Computation Telemetry for Mobile PWA Miners",
    link: "https://news.google.com/search?q=crypto+mining",
    source: "Web3 Gazette",
    published: "2026-10-29T15:00:00.000Z",
    category: "Mining",
    snippet: "The Obsidian Kinetic node protocol allows zero-battery drain background block reward synchronization.",
  },
  {
    id: "fb-4",
    title: "Regulatory Clarity Accelerates Institutional Crypto Staking Inflows Across APAC",
    link: "https://news.google.com/search?q=crypto+regulation",
    source: "Global FinTech Watch",
    published: "2026-10-29T13:00:00.000Z",
    category: "Regulation",
    snippet: "Central banking digital authorities announce streamlined sandboxes for validated consensus participants.",
  },
  {
    id: "fb-5",
    title: "DeFi Total Value Locked Crosses Landmark Milestone Driven by Yield Multipliers",
    link: "https://news.google.com/search?q=defi",
    source: "DeFi Pulse Review",
    published: "2026-10-29T11:00:00.000Z",
    category: "DeFi",
    snippet: "Automated liquidity protocols and validator rewards set new annual highs as retail staking accelerates.",
  },
];

function extractTag(xmlItem: string, tagName: string): string {
  const match = xmlItem.match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"));
  if (!match) return "";
  let val = match[1].trim();
  // Strip CDATA
  val = val.replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim();
  // Strip inner HTML tags
  val = val.replace(/<[^>]+>/g, "").trim();
  return val;
}

function parseRssXml(xml: string, defaultSource = "Google News"): CleanArticle[] {
  const items: CleanArticle[] = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];

  for (let i = 0; i < Math.min(itemMatches.length, 25); i++) {
    const rawItem = itemMatches[i];
    const title = extractTag(rawItem, "title");
    const link = extractTag(rawItem, "link") || extractTag(rawItem, "guid");
    const pubDate = extractTag(rawItem, "pubDate");
    const source = extractTag(rawItem, "source") || defaultSource;
    const description = extractTag(rawItem, "description");

    if (title && link) {
      // Determine category from title keywords
      let category = "Crypto";
      const lower = title.toLowerCase();
      if (lower.includes("bitcoin") || lower.includes("btc")) category = "Bitcoin";
      else if (lower.includes("ethereum") || lower.includes("eth")) category = "Ethereum";
      else if (lower.includes("mining") || lower.includes("hash")) category = "Mining";
      else if (lower.includes("defi") || lower.includes("yield")) category = "DeFi";
      else if (lower.includes("sec") || lower.includes("law") || lower.includes("policy")) category = "Regulation";

      items.push({
        id: `rss-${i}-${Date.now()}`,
        title,
        link,
        source: source || defaultSource,
        published: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
        category,
        snippet: description ? description.slice(0, 160) + "..." : "Tap to read full article coverage on source...",
      });
    }
  }

  return items;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const customFeed = searchParams.get("feed");
  const feedUrl = customFeed || "https://news.google.com/rss/search?q=crypto&hl=en-US&gl=US&ceid=US:en";

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; DCoinNewsAggregator/1.0)",
        Accept: "application/rss+xml, application/xml, text/xml",
      },
      next: { revalidate: 300 }, // 5 min cache
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json({ ok: true, source: "fallback", articles: FALLBACK_ARTICLES });
    }

    const xml = await res.text();
    const parsedArticles = parseRssXml(xml);

    if (parsedArticles.length === 0) {
      return NextResponse.json({ ok: true, source: "fallback", articles: FALLBACK_ARTICLES });
    }

    return NextResponse.json({
      ok: true,
      source: "live_rss",
      count: parsedArticles.length,
      articles: parsedArticles,
    });
  } catch (error) {
    console.warn("RSS live fetch encountered error, serving fallback cache:", error);
    return NextResponse.json({
      ok: true,
      source: "fallback_cache",
      articles: FALLBACK_ARTICLES,
    });
  }
}