import { API_BASE_URL } from "@/config/api";
import { NewsItem } from "@/types";

type BackendNewsArticle = {
  id: string;
  source: string;
  title: string;
  url: string;
  summary?: string | null;
  content?: string | null;
  image_url?: string | null;
  published_at?: string | null;
  language?: string;
  tags?: string[] | null;
  content_type?: string;
};

const COLORS = ["#3F6FD1", "#0EA5E9", "#3F8F46", "#B45309", "#7C3AED", "#F59E0B"];
const EMOJIS: Record<string, string> = {
  statistics: "📊",
  article: "📰",
  news: "📰",
};

let cachedNews: NewsItem[] = [];

function colorFor(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash += value.charCodeAt(i);
  return COLORS[hash % COLORS.length];
}

function tagFor(article: BackendNewsArticle) {
  return article.tags?.[0] ?? article.content_type ?? "news";
}

function mapArticle(article: BackendNewsArticle): NewsItem {
  const tag = tagFor(article);
  const summary = article.summary || article.content?.slice(0, 220) || "";
  const body = article.content || summary;

  return {
    id: article.id,
    title: article.title,
    titleKa: article.title,
    source: article.source,
    date: article.published_at ?? "",
    tag,
    tagKa: tag,
    emoji: EMOJIS[article.content_type ?? "news"] ?? "📰",
    image: colorFor(article.source || article.id),
    imageUrl: article.image_url ?? undefined,
    url: article.url,
    summary,
    summaryKa: summary,
    body,
    bodyKa: body,
  };
}

export async function fetchNews(limit = 20, offset = 0) {
  const response = await fetch(`${API_BASE_URL}/content/news?limit=${limit}&offset=${offset}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Could not load news.");
  const articles = (await response.json()) as BackendNewsArticle[];
  const items = articles.map(mapArticle);
  cachedNews = offset === 0 ? items : [...cachedNews, ...items];
  return items;
}

export function getCachedNews(id?: string) {
  return cachedNews.find((item) => item.id === id);
}
