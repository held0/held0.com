import { promises as fs } from "node:fs";
import path from "node:path";

// Besucher aller Seiten (Umami) für /admin/besucher. Die Datei schreibt der Watchdog stündlich (visitors-export.mjs).
const DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

export type Day = { date: string; visits: number; visitors: number; views: number };
type Raw = { generatedAt: string; sites: { domain: string; days: Day[] }[] };
export type SiteStats = {
  domain: string; yesterday: number; avg7: number; avg30: number; sum30: number; prevAvg7: number; trend: number | null;
  visitors7: number; pagesPerVisit: number; series: number[]; outliers: string[];
};

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// Bot-Tage (z. B. Crawler am 03.12.2026 auf cinenow: 849 statt ~20) zählen nicht in die Schnitte
export function isOutlier(visits: number, med: number) { return visits >= Math.max(40, 6 * Math.max(med, 1)); }

export function stats(domain: string, days: Day[], today: string): SiteStats {
  const by = new Map(days.map(d => [d.date, d]));
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => addDays(today, -(to - i)));
  const last30 = range(1, 30), med = median(last30.map(d => by.get(d)?.visits || 0));
  const outliers = last30.filter(d => isOutlier(by.get(d)?.visits || 0, med));
  const val = (d: string) => (outliers.includes(d) ? null : by.get(d)?.visits || 0);
  const avg = (ds: string[]) => { const v = ds.map(val).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const d7 = range(1, 7), p7 = range(8, 14);
  const avg7 = avg(d7), prevAvg7 = avg(p7), avg30 = avg(last30);
  const clean = last30.filter(d => !outliers.includes(d));
  const views = clean.reduce((a, d) => a + (by.get(d)?.views || 0), 0), visits = clean.reduce((a, d) => a + (by.get(d)?.visits || 0), 0);
  return {
    domain, yesterday: by.get(addDays(today, -1))?.visits || 0, avg7, avg30, sum30: visits, prevAvg7,
    trend: prevAvg7 > 0 ? (avg7 - prevAvg7) / prevAvg7 : null,
    visitors7: d7.reduce((a, d) => a + (outliers.includes(d) ? 0 : by.get(d)?.visitors || 0), 0),
    pagesPerVisit: visits ? views / visits : 0,
    series: last30.map(d => (outliers.includes(d) ? med : by.get(d)?.visits || 0)), outliers,
  };
}

export async function loadVisitors(today: string): Promise<{ generatedAt: string | null; sites: SiteStats[] }> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(DIR, "visitors.json"), "utf8")) as Raw;
    return { generatedAt: raw.generatedAt, sites: raw.sites.map(s => stats(s.domain, s.days, today)).sort((a, b) => b.avg7 - a.avg7) };
  } catch {
    return { generatedAt: null, sites: [] };
  }
}
