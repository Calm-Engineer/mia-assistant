export interface SearchResult {
  title: string;
  url: string;
  description: string;
}

interface PerplexityResultRaw {
  title: string;
  url: string;
  snippet?: string;
  date?: string | null;
  last_updated?: string | null;
}

interface PerplexitySearchResponse {
  results: PerplexityResultRaw[];
  id: string;
  server_time?: string | null;
}

/** Calls Perplexity's Search API. Throws on missing key or non-OK response. */
async function perplexitySearch(
  query: string,
  maxResults: number,
  opts: { recency?: 'day' | 'week' | 'month' | 'year' } = {}
): Promise<PerplexityResultRaw[]> {
  const apiKey = process.env.PERPLEXITY_API_KEY;
  if (!apiKey) {
    throw new Error('PERPLEXITY_API_KEY is not set');
  }
  const body: Record<string, unknown> = {
    query,
    max_results: Math.min(Math.max(maxResults, 1), 20),
  };
  if (opts.recency) body.search_recency_filter = opts.recency;

  const response = await fetch('https://api.perplexity.ai/search', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Perplexity API error ${response.status}: ${text || response.statusText}`);
  }

  const data = (await response.json()) as PerplexitySearchResponse;
  return data.results ?? [];
}

/** Main web search via Perplexity's Search API. Retries with simplified query on failure for complex queries (e.g. "2026 trends"). */
export async function webSearch(
  query: string,
  maxResults: number = 5
): Promise<{ success: boolean; results?: SearchResult[]; query?: string; error?: string }> {
  const doSearch = async (q: string): Promise<{ success: boolean; results?: SearchResult[]; error?: string }> => {
    try {
      const raw = await perplexitySearch(q, maxResults);
      const items = raw.slice(0, maxResults).map((r) => ({
        title: r.title,
        url: r.url,
        snippet: r.snippet ?? '',
        description: r.snippet ?? '',
      }));
      return { success: true, results: items };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (typeof console !== 'undefined' && console.error) {
        console.error('Perplexity search error:', message);
      }
      return { success: false, error: message };
    }
  };

  let out = await doSearch(query);
  if (out.success && out.results && out.results.length > 0) {
    return { success: true, results: out.results, query };
  }
  const simplified = query.replace(/\b(2026|trends|latest|today)\b/gi, '').trim() || query.split(/\s+/).slice(0, 4).join(' ');
  if (simplified !== query) {
    out = await doSearch(simplified);
    if (out.success && out.results && out.results.length > 0) {
      return { success: true, results: out.results, query: simplified };
    }
  }
  return { success: out.success, results: out.results ?? [], error: out.error, query };
}

/** News search via Perplexity's Search API, scoped to the past week. Retries with simplified topic if first attempt fails. */
export async function getNewsHeadlines(
  topic: string = 'AI technology',
  maxResults: number = 5
): Promise<{
  success: boolean;
  results?: Array<{ title: string; url: string; snippet: string; source: string; date: string | number }>;
  articles?: Array<{ title: string; url: string; source: string; publishedAt: string }>;
  topic?: string;
  error?: string;
}> {
  const doNews = async (t: string): Promise<{ success: boolean; results?: unknown[]; articles?: unknown[]; error?: string }> => {
    try {
      const raw = await perplexitySearch(t, maxResults, { recency: 'week' });
      const items = raw.slice(0, maxResults).map((r) => {
        let source = '';
        try {
          source = r.url ? new URL(r.url).hostname : '';
        } catch {
          source = '';
        }
        return {
          title: r.title ?? '',
          url: r.url ?? '',
          snippet: r.snippet ?? '',
          source,
          date: r.date ?? '',
        };
      });
      const articles = items.map((r) => ({
        title: r.title,
        url: r.url,
        source: r.source,
        publishedAt: r.date ? String(r.date) : '',
      }));
      return { success: true, results: items, articles };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (typeof console !== 'undefined' && console.error) {
        console.error('Perplexity news error:', message);
      }
      return { success: false, error: message };
    }
  };

  let out = await doNews(topic);
  if (out.success && out.results && (out.results as unknown[]).length > 0) {
    return { success: true, results: out.results as Array<{ title: string; url: string; snippet: string; source: string; date: string | number }>, articles: out.articles as Array<{ title: string; url: string; source: string; publishedAt: string }>, topic };
  }
  const simplifiedTopic = topic.replace(/\b(2026|trends|latest)\b/gi, '').trim() || 'technology';
  out = await doNews(simplifiedTopic);
  if (out.success && out.results && (out.results as unknown[]).length > 0) {
    return { success: true, results: out.results as Array<{ title: string; url: string; snippet: string; source: string; date: string | number }>, articles: out.articles as Array<{ title: string; url: string; source: string; publishedAt: string }>, topic: simplifiedTopic };
  }
  const fallback = await webSearch(`${topic} news today`, maxResults);
  if (fallback.success && fallback.results?.length) {
    const resultsWithMeta = fallback.results.map((r) => {
      let source = '';
      try {
        if (r.url) source = new URL(r.url).hostname;
      } catch {
        source = '';
      }
      return { title: r.title, url: r.url, snippet: r.description, source, date: '' };
    });
    const articles = resultsWithMeta.map((r) => ({ title: r.title, url: r.url, source: r.source, publishedAt: '' }));
    return { success: true, results: resultsWithMeta, articles, topic };
  }
  return { success: false, error: (out as { error?: string }).error, results: [], articles: [] };
}

/** Deep research — chains multiple searches. */
export async function researchTopic(
  topic: string,
  depth: 'shallow' | 'deep' = 'shallow'
): Promise<{
  success: boolean;
  results?: Array<SearchResult | { title: string; url: string; snippet: string; source: string; date: string | number }>;
  topic?: string;
  error?: string;
}> {
  try {
    const mainSearch = await webSearch(topic, depth === 'deep' ? 8 : 5);

    if (depth === 'shallow' || !mainSearch.success) {
      return mainSearch;
    }

    const newsSearch = await getNewsHeadlines(topic, 3);
    const combined = [
      ...(mainSearch.results ?? []),
      ...(newsSearch.results ?? []),
    ];
    return { success: true, results: combined, topic };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message, results: [] };
  }
}

/** Fetch and extract text from a URL. Returns object for compatibility with existing callers. */
export async function fetchPageContent(url: string): Promise<{
  success: boolean;
  content?: string;
  title?: string;
  error?: string;
}> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MIA-NOVA/1.0)' },
      signal: AbortSignal.timeout(8000),
    });
    const html = await response.text();
    const text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 15000);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch?.[1]?.trim();
    return { success: true, content: text, title };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: `Could not fetch page: ${message}` };
  }
}
