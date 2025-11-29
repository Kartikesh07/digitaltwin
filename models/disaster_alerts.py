import requests
from bs4 import BeautifulSoup
import logging
import re
import json
from datetime import datetime
import time
from threading import Thread, Lock
import os

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class DisasterAlertService:
    def __init__(self, cache_file="data/disaster_alerts.json"):
        self.alerts = []
        self.cache_file = cache_file
        self.last_update = None
        self.update_lock = Lock()
        self._ensure_cache_dir()
        self._load_cached_alerts()
        
        # Start background update thread
        self.update_thread = Thread(target=self._background_update_loop, daemon=True)
        self.update_thread.start()
    
    def _ensure_cache_dir(self):
        """Make sure the cache directory exists"""
        cache_dir = os.path.dirname(self.cache_file)
        if not os.path.exists(cache_dir):
            os.makedirs(cache_dir)
    
    def _load_cached_alerts(self):
        """Load alerts from cache file if available"""
        try:
            if os.path.exists(self.cache_file):
                with open(self.cache_file, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    self.alerts = data.get('alerts', [])
                    self.last_update = data.get('last_update')
                    logger.info(f"Loaded {len(self.alerts)} alerts from cache")
        except Exception as e:
            logger.error(f"Error loading cached alerts: {e}")
    
    def _save_alerts_to_cache(self):
        """Save current alerts to cache file"""
        try:
            with open(self.cache_file, 'w', encoding='utf-8') as f:
                json.dump({
                    'alerts': self.alerts,
                    'last_update': datetime.now().isoformat()
                }, f, indent=2)
        except Exception as e:
            logger.error(f"Error saving alerts to cache: {e}")
    
    def _background_update_loop(self):
        """Background thread that periodically updates alerts"""
        while True:
            try:
                self.update_alerts()
                # Sleep for 15 minutes
                time.sleep(900)
            except Exception as e:
                logger.error(f"Error in background update: {e}")
                # Sleep for 5 minutes on error before retrying
                time.sleep(300)
    
    def update_alerts(self):
        """Update disaster alerts by scraping various sources"""
        with self.update_lock:
            try:
                logger.info("Updating disaster alerts...")
                new_alerts = []
                
                # Source 1: Karnataka State Disaster Management Authority
                ksdma_alerts = self._scrape_ksdma()
                if ksdma_alerts:
                    new_alerts.extend(ksdma_alerts)
                
                # Source 2: IMD Weather Alerts
                imd_alerts = self._scrape_imd_weather()
                if imd_alerts:
                    new_alerts.extend(imd_alerts)
                
                # Source 3: NDTV News alerts
                ndtv_alerts = self._scrape_ndtv_news()
                if ndtv_alerts:
                    new_alerts.extend(ndtv_alerts)
                
                # Add more sources as needed
                
                if new_alerts:
                    # Filter for Bengaluru-related alerts
                    filtered_alerts = self._filter_for_bengaluru(new_alerts)
                    
                    # Merge with existing alerts, removing duplicates
                    self._merge_alerts(filtered_alerts)
                    
                    # Save to cache
                    self._save_alerts_to_cache()
                    
                self.last_update = datetime.now().isoformat()
                logger.info(f"Alert update complete. Total alerts: {len(self.alerts)}")
                return True
            except Exception as e:
                logger.error(f"Error updating alerts: {e}")
                return False
    
    def _scrape_ksdma(self):
        """Scrape alerts from Karnataka State Disaster Management Authority"""
        alerts = []
        try:
            # KSDMA website URL
            url = "https://ksdma.karnataka.gov.in/"
            response = requests.get(url, timeout=10)
            if response.status_code == 200:
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # Extract alerts (this will need customization based on their HTML structure)
                alert_sections = soup.select('.alert-box, .emergency-notice, .news-updates')
                for section in alert_sections:
                    # Extract title and content
                    title_elem = section.select_one('h3, h4, .title, strong')
                    title = title_elem.get_text().strip() if title_elem else "KSDMA Alert"
                    
                    content_elem = section.select_one('p, .content, .description')
                    content = content_elem.get_text().strip() if content_elem else section.get_text().strip()
                    
                    # Extract date if available
                    date_elem = section.select_one('.date, time')
                    date = date_elem.get_text().strip() if date_elem else datetime.now().strftime("%Y-%m-%d")
                    
                    alerts.append({
                        'source': 'KSDMA',
                        'title': title,
                        'content': content,
                        'date': date,
                        'severity': self._determine_severity(title + " " + content),
                        'url': url
                    })
            
            logger.info(f"Scraped {len(alerts)} alerts from KSDMA")
            return alerts
        except Exception as e:
            logger.error(f"Error scraping KSDMA: {e}")
            return []
    
    def _scrape_imd_weather(self):
        """Scrape weather alerts from IMD"""
        alerts = []
        try:
            # IMD website URL for Bengaluru region
            url = "https://mausam.imd.gov.in/bengaluru/"
            response = requests.get(url, timeout=10)
            if response.status_code == 200:
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # Extract weather warnings/alerts
                warning_sections = soup.select('.warning, .alert, .forecast')
                for section in warning_sections:
                    # Extract relevant information
                    title = "Weather Alert"
                    content = section.get_text().strip()
                    date = datetime.now().strftime("%Y-%m-%d")
                    
                    alerts.append({
                        'source': 'IMD Weather',
                        'title': title,
                        'content': content,
                        'date': date,
                        'severity': self._determine_severity(content),
                        'url': url
                    })
            
            logger.info(f"Scraped {len(alerts)} alerts from IMD")
            return alerts
        except Exception as e:
            logger.error(f"Error scraping IMD: {e}")
            return []
    
    def _scrape_ndtv_news(self):
        """Scrape disaster news from NDTV"""
        alerts = []
        try:
            # Search for Bengaluru disaster news
            url = "https://www.ndtv.com/search?searchtext=bengaluru%20disaster"
            response = requests.get(url, timeout=10)
            if response.status_code == 200:
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # Extract news articles
                news_items = soup.select('.news_item, .article, .story')[:5]  # Take only top 5
                for item in news_items:
                    # Extract title and URL
                    title_elem = item.select_one('h2, .title, .headline')
                    title = title_elem.get_text().strip() if title_elem else "News Alert"
                    
                    # Get content preview
                    content_elem = item.select_one('p, .content, .description')
                    content = content_elem.get_text().strip() if content_elem else ""
                    
                    # Extract date if available
                    date_elem = item.select_one('.date, time')
                    date = date_elem.get_text().strip() if date_elem else datetime.now().strftime("%Y-%m-%d")
                    
                    # Get article URL
                    link_elem = item.select_one('a')
                    article_url = link_elem['href'] if link_elem and 'href' in link_elem.attrs else url
                    
                    alerts.append({
                        'source': 'NDTV News',
                        'title': title,
                        'content': content,
                        'date': date,
                        'severity': self._determine_severity(title + " " + content),
                        'url': article_url
                    })
            
            logger.info(f"Scraped {len(alerts)} news items from NDTV")
            return alerts
        except Exception as e:
            logger.error(f"Error scraping NDTV: {e}")
            return []
    
    def _filter_for_bengaluru(self, alerts):
        """Filter alerts to include only those relevant to Bengaluru"""
        bengaluru_keywords = [
            'bengaluru', 'bangalore', 'karnataka', 'electronic city', 'whitefield',
            'koramangala', 'indiranagar', 'mg road', 'majestic', 'hebbal', 'yelahanka',
            'hosur road', 'silk board', 'outer ring road', 'kempegowda', 'belandur',
            'bannerghatta', 'marathahalli', 'vijayanagar', 'jayanagar'
        ]
        
        filtered_alerts = []
        for alert in alerts:
            alert_text = (alert.get('title', '') + ' ' + alert.get('content', '')).lower()
            if any(keyword in alert_text for keyword in bengaluru_keywords):
                filtered_alerts.append(alert)
        
        logger.info(f"Filtered {len(filtered_alerts)} Bengaluru-relevant alerts from {len(alerts)} total")
        return filtered_alerts
    
    def _merge_alerts(self, new_alerts):
        """Merge new alerts with existing ones, avoiding duplicates"""
        if not new_alerts:
            return
        
        # Create a set of existing alert content for efficient duplicate checking
        existing_content = {alert['content'] for alert in self.alerts if 'content' in alert}
        
        # Add only non-duplicate alerts
        for alert in new_alerts:
            if alert['content'] not in existing_content:
                self.alerts.append(alert)
                existing_content.add(alert['content'])
        
        # Sort alerts by date, newest first
        self.alerts.sort(key=lambda x: x.get('date', ''), reverse=True)
        
        # Keep only the latest 20 alerts
        self.alerts = self.alerts[:20]
    
    def _determine_severity(self, text):
        """Determine the severity of an alert based on its content"""
        text = text.lower()
        
        critical_keywords = ['emergency', 'severe', 'critical', 'evacuate', 'evacuation', 'deadly', 'death', 
                           'fatality', 'fatal', 'danger', 'dangerous', 'warning', 'red alert']
                           
        high_keywords = ['flood', 'flooding', 'fire', 'earthquake', 'landslide', 'storm', 'cyclone', 
                        'heavy rain', 'damage', 'disaster', 'injured', 'injury', 'traffic disruption', 'closed']
                        
        moderate_keywords = ['alert', 'caution', 'watch', 'risk', 'prepare', 'warning', 'advisory',
                           'delay', 'moderate', 'expected']
        
        if any(keyword in text for keyword in critical_keywords):
            return 'critical'
        elif any(keyword in text for keyword in high_keywords):
            return 'high'
        elif any(keyword in text for keyword in moderate_keywords):
            return 'moderate'
        else:
            return 'low'
    
    def get_alerts(self, count=10):
        """Get the most recent disaster alerts"""
        with self.update_lock:
            return {
                'alerts': self.alerts[:count],
                'last_updated': self.last_update
            }
