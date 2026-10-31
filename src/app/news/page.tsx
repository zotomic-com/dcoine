"use client";

import { useState, useEffect } from "react";
import AppHeader from "@/components/AppHeader";
import BottomNav from "@/components/BottomNav";
import { NewsArticle } from "@/lib/store";
import { Rss, RefreshCw, Search, CheckCircle2, ExternalLink } from "lucide-react";

const CATEGORIES = ["All", "Bitcoin", "Ethereum", "Mining", "DeFi", "Regulation"];

export default function CryptoNews() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const refreshNews = async () => {
    try {
      setRefreshing(true);
      const res = await fetch("/api/news");
      const data = await res.json();
      if (data && data.articles) {
        setArticles(data.articles);
      }
    } catch (e) {
      console.error("Failed to fetch news:", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    fetch("/api/news")
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data?.articles) {
          setArticles(data.articles);
        }
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredArticles = articles.filter((item) => {
    const matchesCategory =
      activeCategory === "All" || item.category.toLowerCase() === activeCategory.toLowerCase();
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.snippet && item.snippet.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#0f131d] text-[#dfe2f1] font-sans">
      <AppHeader />

      <main className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-4">
        {/* News Feed Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-[#131b2e] border border-[#1e293b] p-4 shadow-xl">
          <div className="absolute top-0 right-0 w-36 h-36 bg-secondary/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Rss className="w-5 h-5 text-secondary" />
              <h1 className="text-sm font-bold text-[#dfe2f1]">
                Crypto Intelligence Hub
              </h1>
            </div>
            <button
              onClick={refreshNews}
              disabled={refreshing}
              className="h-7 px-2.5 rounded-lg bg-[#1c1f2a] hover:bg-[#262a35] border border-[#1e293b] text-primary text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition-all"
              type="button"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>{refreshing ? "Updating..." : "Refresh"}</span>
            </button>
          </div>

          <p className="text-xs text-[#94a3b8] leading-relaxed">
            Real-time multi-source crypto RSS aggregation directly parsed and verified for D Coin miners.
          </p>

          {/* Search Bar */}
          <div className="mt-3 relative">
            <input
              type="text"
              placeholder="Search news, topics, keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0a0e18] border border-[#1e293b] text-xs text-[#dfe2f1] placeholder-[#64748b] focus:border-primary focus:outline-none transition-all"
            />
            <Search className="absolute left-2.5 top-2.5 text-[#64748b] w-4 h-4" />
          </div>
        </section>

        {/* Category Horizontal Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              type="button"
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                activeCategory === cat
                  ? "bg-primary text-[#003824] shadow-[0_0_12px_rgba(78,222,163,0.3)] font-bold"
                  : "bg-[#131b2e] text-[#94a3b8] border border-[#1e293b] hover:text-[#dfe2f1]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Articles Feed */}
        <section className="flex flex-col gap-3">
          {loading ? (
            // Skeleton loaders
            [1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] animate-pulse flex flex-col gap-2.5"
              >
                <div className="h-4 bg-[#1c1f2a] rounded w-1/3" />
                <div className="h-5 bg-[#1c1f2a] rounded w-full" />
                <div className="h-3 bg-[#1c1f2a] rounded w-4/5" />
              </div>
            ))
          ) : filteredArticles.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-[#131b2e] border border-[#1e293b] text-[#94a3b8] text-xs">
              No crypto headlines found matching your filter criteria.
            </div>
          ) : (
            filteredArticles.map((article) => (
              <article
                key={article.id}
                className="group p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] hover:border-primary/40 transition-all flex flex-col gap-2.5 shadow-md"
              >
                {/* Meta info */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-secondary/10 text-secondary text-[10px] font-bold uppercase tracking-wider border border-secondary/20">
                      {article.category}
                    </span>
                    <span className="text-[11px] font-semibold text-[#94a3b8]">
                      {article.source}
                    </span>
                  </div>
                  <span className="text-[10px] text-[#64748b]">
                    {new Date(article.published).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                {/* Headline */}
                <h2 className="text-xs font-bold text-[#dfe2f1] leading-snug group-hover:text-primary transition-colors">
                  {article.title}
                </h2>

                {/* Snippet */}
                {article.snippet && (
                  <p className="text-[11px] text-[#94a3b8] line-clamp-2 leading-relaxed">
                    {article.snippet}
                  </p>
                )}

                {/* Source Link Out Button */}
                <div className="pt-2 border-t border-[#1e293b]/60 flex items-center justify-between">
                  <span className="text-[10px] text-[#64748b] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                    <span>Source verified</span>
                  </span>
                  <a
                    href={article.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                  >
                    <span>Read Full Story</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}