import { NextResponse } from "next/server";

interface TrendItem {
  keyword: string;
  category: "tourism" | "weather" | "traffic" | "economy" | "marine";
  traffic: string;
  trendDirection: "up" | "down" | "stable";
  relatedCountries: string[];
  source: string;
}

const GOOGLE_TRENDS_RSS_TH = "https://trends.google.com/trending/rss?geo=TH";

const PHUKET_PATTERNS = [
  /phuket/i,
  /patong/i,
  /phang nga/i,
  /krabi/i,
  /khao lak/i,
  /andaman/i,
  /monsoon/i,
  /rain/i,
  /storm/i,
  /flood/i,
  /traffic/i,
  /airport/i,
  /flight/i,
  /ferry/i,
  /pier/i,
  /hotel/i,
  /tourism/i,
  /beach/i,
  /boat/i,
  /wave/i,
  /ภูเก็ต/i,
  /พังงา/i,
  /กระบี่/i,
  /ฝน/i,
  /น้ำท่วม/i,
  /จราจร/i,
  /สนามบิน/i,
  /นักท่องเที่ยว/i,
  /ทะเล/i,
  /เรือ/i,
  /คลื่น/i,
] as const;

function categorizeKeyword(kw: string): TrendItem["category"] {
  if (/weather|monsoon|rain|storm|flood|wave|ฝน|พายุ|น้ำท่วม|คลื่น/i.test(kw)) {
    return "weather";
  }

  if (/traffic|road|crash|airport|flight|bus|จราจร|ถนน|อุบัติเหตุ|สนามบิน/i.test(kw)) {
    return "traffic";
  }

  if (/hotel|occupancy|diesel|baht|economy|price|inflation|เศรษฐกิจ|ราคา/i.test(kw)) {
    return "economy";
  }

  if (/ferry|pier|beach|marine|sea|boat|diving|ทะเล|เรือ|หาด/i.test(kw)) {
    return "marine";
  }

  return "tourism";
}

function isPhuketRelated(title: string): boolean {
  return PHUKET_PATTERNS.some((pattern) => pattern.test(title));
}

async function fetchGoogleTrendsRSS(url: string): Promise<TrendItem[]> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AndamanPulse/1.0)" },
    });

    if (!res.ok) {
      return [];
    }

    const xml = await res.text();
    const items: TrendItem[] = [];
    const itemRegex = /<item>[\s\S]*?<\/item>/g;
    let match: RegExpExecArray | null;

    while ((match = itemRegex.exec(xml)) !== null) {
      const itemXml = match[0];
      const titleMatch = itemXml.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/);
      const trafficMatch = itemXml.match(/<ht:approx_traffic>(.*?)<\/ht:approx_traffic>/);

      if (!titleMatch) {
        continue;
      }

      const title = titleMatch[1];
      if (!isPhuketRelated(title)) {
        continue;
      }

      items.push({
        keyword: title,
        category: categorizeKeyword(title),
        traffic: trafficMatch?.[1] ?? "n/a",
        trendDirection: "up",
        relatedCountries: ["Thailand"],
        source: "Google Trends",
      });
    }

    return items;
  } catch {
    return [];
  }
}

/** Only searches Google reports today. An empty list means nothing local is trending. */
export async function GET() {
  const searches = (item: TrendItem) => parseInt(item.traffic.replace(/[^0-9]/g, ""), 10) || 0;
  const live = await fetchGoogleTrendsRSS(GOOGLE_TRENDS_RSS_TH);
  const unique = [...new Map(live.map((item) => [item.keyword.toLowerCase(), item])).values()];

  return NextResponse.json({
    keywords: unique.sort((a, b) => searches(b) - searches(a)).slice(0, 12),
    lastUpdated: new Date().toISOString(),
    source: "Google Trends RSS (TH)",
  });
}
