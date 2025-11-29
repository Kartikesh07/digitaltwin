import os
import requests
from bs4 import BeautifulSoup
import google.generativeai as genai
from dotenv import load_dotenv
import time
import json
import re
import random
import feedparser

# Load environment variables
load_dotenv()

# Configure Gemini API
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    print("WARNING: GEMINI_API_KEY not found for NewsService")
else:
    genai.configure(api_key=GEMINI_API_KEY)

class NewsService:
    def __init__(self):
        self.model = genai.GenerativeModel('gemini-2.5-pro')
        self.cache = {
            "data": None,
            "timestamp": 0
        }
        # Cache duration of 1 hour (3600 seconds)
        self.cache_duration = 3600

    def _scrape_news(self):
        """Scrapes news headlines from a list of predefined sources."""
        
        # Define RSS feeds - more reliable than web scraping
        rss_feeds = [
            {
                "name": "Deccan Herald",
                "url": "https://www.deccanherald.com/rss/city.rss",
                "type": "rss"
            },
            {
                "name": "The Hindu - Bengaluru",
                "url": "https://www.thehindu.com/news/cities/bangalore/?service=rss",
                "type": "rss"
            },
            {
                "name": "Times of India - Bengaluru",
                "url": "https://timesofindia.indiatimes.com/rssfeeds/-2128833038.cms",
                "type": "rss"
            },
        ]
        
        # Define HTML sources as backup
        html_sources = [
            {
                "name": "Deccan Herald",
                "url": "https://www.deccanherald.com/india/karnataka/bengaluru",
                "base_url": "https://www.deccanherald.com",
                "selectors": [
                    "article h2 a",
                    "article .card-title a",
                    ".article-title-text"
                ]
            },
            {
                "name": "The Hindu",
                "url": "https://www.thehindu.com/news/cities/bangalore/",
                "base_url": "",
                "selectors": [
                    ".story-card .title a",
                    ".story-card-news h3 a",
                    ".main-content h3 a[href]"
                ]
            },
            {
                "name": "Bangalore Mirror",
                "url": "https://bangaloremirror.indiatimes.com/bangalore",
                "base_url": "https://bangaloremirror.indiatimes.com",
                "selectors": [
                    ".card-wrapper h2 a",
                    ".card-wrapper h3 a",
                    ".top-story a.w_tle"
                ]
            },
            {
                "name": "Indian Express",
                "url": "https://indianexpress.com/section/cities/bangalore/",
                "base_url": "",
                "selectors": [
                    ".article h2 a",
                    ".articles h3 a",
                    ".title a"
                ]
            }
        ]
        
        all_articles = []
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml',
            'Accept-Language': 'en-US,en;q=0.9'
        }

        # First try RSS feeds (more reliable)
        print("Attempting to fetch news from RSS feeds...")
        for feed in rss_feeds:
            try:
                print(f"Parsing RSS feed: {feed['name']}...")
                feed_data = feedparser.parse(feed['url'])
                
                count = 0
                for entry in feed_data.entries[:15]:  # Limit to 15 entries per feed
                    title = entry.title
                    link = entry.link
                    
                    if title and link:
                        # Filter out non-Bengaluru news
                        bengaluru_terms = ['bengaluru', 'bangalore', 'karnataka', 'bbmp', 'metro']
                        if any(term in title.lower() for term in bengaluru_terms):
                            # Avoid duplicates
                            if not any(a['headline'] == title for a in all_articles):
                                all_articles.append({
                                    "headline": title,
                                    "link": link,
                                    "source": feed['name']
                                })
                                count += 1
                
                print(f"Found {count} new articles from {feed['name']} RSS.")
            except Exception as e:
                print(f"Error parsing RSS feed {feed['name']}: {e}")
                continue
                
        # Then try HTML scraping as backup
        if len(all_articles) < 10:
            print("Not enough articles from RSS, trying HTML scraping...")
            for source in html_sources:
                try:
                    print(f"Scraping news from {source['name']}...")
                    response = requests.get(source["url"], headers=headers, timeout=20)
                    response.raise_for_status()
                    soup = BeautifulSoup(response.text, 'html.parser')
                    
                    count = 0
                    for selector in source["selectors"]:
                        elements = soup.select(selector)
                        if elements:
                            print(f"Found {len(elements)} elements with selector '{selector}'")
                            for a_tag in elements:
                                try:
                                    headline = a_tag.get_text(strip=True)
                                    link = a_tag.get('href')
                                    
                                    if headline and link:
                                        if not link.startswith('http'):
                                            link = f"{source['base_url']}{link}"
                                        
                                        # Check for Bengaluru relevance
                                        bengaluru_terms = ['bengaluru', 'bangalore', 'karnataka', 'bbmp', 'metro']
                                        if any(term in headline.lower() for term in bengaluru_terms):
                                            # Avoid duplicates
                                            if not any(a['headline'] == headline for a in all_articles):
                                                all_articles.append({
                                                    "headline": headline, 
                                                    "link": link,
                                                    "source": source["name"]
                                                })
                                                count += 1
                                except Exception as item_error:
                                    print(f"Error processing item: {item_error}")
                                    continue
                            
                            # If we found articles with this selector, don't try the others
                            if count > 0:
                                break
                    
                    print(f"Found {count} new articles from {source['name']} HTML.")
                except Exception as e:
                    print(f"Error scraping {source['name']}: {e}")
                    continue

        print(f"Total articles found: {len(all_articles)}")
        
        # Return what we have - no fallback to mock data
        return all_articles[:40]

    def _analyze_with_gemini(self, articles):
        """Uses Gemini to filter, categorize, and summarize news."""
        if not GEMINI_API_KEY or not articles:
            return []

        # Create a JSON string of articles for the prompt
        articles_json_str = json.dumps(articles)

        prompt = f"""
        You are an expert city news analyst for Bengaluru. I will provide you with a list of news headlines.
        Your task is to identify the most important articles relevant to life in Bengaluru, focusing on civic issues, infrastructure, and environment.

        For each relevant and recent article, provide a one-sentence summary and categorize it.

        **Categories:**
        - Civic Issues (e.g., water supply, power cuts, road conditions)
        - Infrastructure (e.g., new flyovers, metro updates)
        - Environment (e.g., pollution, green initiatives, waste management)
        - Public Transport
        - Public Safety
        - Policy & Governance
        - Community & Events

        **Input JSON:**
        {articles_json_str}

        **Instructions:**
        1. IMPORTANT: You MUST select at least 5-8 articles from the provided list.
        2. Create a JSON object for each selected article with the following keys: "headline", "link", "summary", "category", and "source".
        3. The "summary" should be a concise, single sentence explaining the key point of the news.
        4. Return a JSON array containing these objects. Your response MUST contain at least 5 items.
        
        **Example Output:**
        [
          {{
            "headline": "BWSSB announces water supply disruption in several areas",
            "link": "https://www.deccanherald.com/...",
            "summary": "The water board has scheduled maintenance, leading to a temporary shutdown of water supply in specified localities.",
            "category": "Civic Issues",
            "source": "Deccan Herald"
          }}
        ]
        """
        try:
            response = self.model.generate_content(prompt)
            # Clean the response to extract only the JSON part
            clean_response = re.search(r'\[.*\]', response.text, re.DOTALL)
            if clean_response:
                result = json.loads(clean_response.group(0))
                print(f"Gemini analysis returned {len(result)} articles")
                return result
            return []
        except Exception as e:
            print(f"Error analyzing news with Gemini: {e}")
            print(f"Response text: {response.text if 'response' in locals() else 'No response'}")
            return []

    def get_news_highlights(self):
        """
        Fetches, analyzes, and returns news highlights for Bengaluru.
        Uses a cache to avoid excessive scraping and API calls.
        """
        current_time = time.time()
        if self.cache["data"] and (current_time - self.cache["timestamp"] < self.cache_duration):
            print("Returning cached news highlights.")
            return self.cache["data"]

        print("Fetching new news highlights.")
        scraped_articles = self._scrape_news()
        
        # If we have articles, analyze them
        if scraped_articles:
            analyzed_news = self._analyze_with_gemini(scraped_articles)
            
            # If AI analysis returns nothing but we have articles, use the raw articles
            if not analyzed_news:
                print("AI analysis returned empty. Using raw headlines.")
                fallback_news = []
                for article in scraped_articles[:5]:
                    fallback_news.append({
                        "headline": article["headline"],
                        "link": article["link"],
                        "summary": "Click to read the full story.",
                        "category": "General News",
                        "source": article.get("source", "News Source")
                    })
                analyzed_news = fallback_news
        else:
            # No articles found at all
            analyzed_news = []

        # Update cache
        self.cache["data"] = analyzed_news
        self.cache["timestamp"] = current_time
        
        return analyzed_news