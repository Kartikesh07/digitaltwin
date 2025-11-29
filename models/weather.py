import requests
import os
import time
import logging
import json
from datetime import datetime
from pathlib import Path

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class WeatherAPI:
    """Client for WeatherAPI.com - free alternative to OpenWeatherMap"""
    
    def __init__(self, api_key=None):
        # Try multiple sources for the API key
        self.api_key = api_key
        
        # If no API key provided, try environment variable
        if not self.api_key:
            self.api_key = os.environ.get('WEATHERAPI_KEY')
            if self.api_key:
                logger.info("API key loaded from WEATHERAPI_KEY environment variable")
            
        # If still no API key, try alternate environment variable names
        if not self.api_key:
            alternate_vars = ['WEATHER_API_KEY', 'WEATHER_API', 'WEATHERAPI']
            for var in alternate_vars:
                if var in os.environ:
                    self.api_key = os.environ.get(var)
                    logger.info(f"API key loaded from {var} environment variable")
                    break
        
        # If still no API key, try to load from config file
        if not self.api_key:
            config_path = Path('config.json')
            if config_path.exists():
                try:
                    with open(config_path, 'r') as f:
                        config = json.load(f)
                        self.api_key = config.get('weatherapi_key')
                        if self.api_key:
                            logger.info("API key loaded from config.json file")
                except Exception as e:
                    logger.error(f"Error loading config file: {e}")
        
        # Final check and warning
        if not self.api_key:
            logger.warning("WeatherAPI.com key not found. Please set the WEATHERAPI_KEY environment variable or add it to config.json.")
        else:
            # Mask the key for security in logs
            masked_key = f"{self.api_key[:4]}...{self.api_key[-4:]}" if len(self.api_key) > 8 else "****"
            logger.info(f"WeatherAPI initialized with key: {masked_key}")
        
        self.base_url = "https://api.weatherapi.com/v1"
        self.last_request_time = 0
        self.min_request_interval = 1  # Minimum seconds between requests to respect rate limits
        self.cache = {}
        self.cache_lifetime = 1800  # 30 minutes cache (weather doesn't change that rapidly)
    
    def _respect_rate_limit(self):
        """Ensure we don't exceed API rate limits"""
        current_time = time.time()
        elapsed = current_time - self.last_request_time
        if elapsed < self.min_request_interval:
            time.sleep(self.min_request_interval - elapsed)
        self.last_request_time = time.time()
    
    def get_current_weather(self, lat, lon):
        """
        Get current weather data for a location
        
        Args:
            lat: Latitude of the location
            lon: Longitude of the location
            
        Returns:
            Weather data dictionary or None if API call fails
        """
        # Check cache first
        cache_key = f"{lat},{lon}"
        current_time = time.time()
        
        if (cache_key in self.cache and 
            current_time - self.cache[cache_key]['timestamp'] < self.cache_lifetime):
            return self.cache[cache_key]['data']
            
        if not self.api_key:
            logger.warning("Cannot make WeatherAPI call: No API key available")
            return None
            
        self._respect_rate_limit()
        
        url = f"{self.base_url}/current.json"
        params = {
            'key': self.api_key,
            'q': f"{lat},{lon}",
            'aqi': 'no'  # We already have our own AQI data
        }
        
        try:
            response = requests.get(url, params=params)
            response.raise_for_status()
            data = response.json()
            
            # Process the data into a more usable format
            processed_data = self._process_weather_data(data)
            
            # Cache the results
            self.cache[cache_key] = {
                'timestamp': current_time,
                'data': processed_data
            }
            
            logger.info(f"Retrieved weather data for ({lat}, {lon}): {processed_data['description']}, {processed_data['temp']}°C")
            return processed_data
            
        except requests.RequestException as e:
            logger.error(f"WeatherAPI.com request failed: {e}")
            return None
    
    def get_forecast(self, lat, lon, days=3):
        """
        Get weather forecast for a location
        
        Args:
            lat: Latitude of the location
            lon: Longitude of the location
            days: Number of days to forecast (1-3 for free tier)
            
        Returns:
            Forecast data dictionary or None if API call fails
        """
        # Check cache first
        cache_key = f"forecast_{lat},{lon}_{days}"
        current_time = time.time()
        
        if (cache_key in self.cache and 
            current_time - self.cache[cache_key]['timestamp'] < self.cache_lifetime):
            return self.cache[cache_key]['data']
            
        if not self.api_key:
            logger.warning("Cannot make WeatherAPI call: No API key available")
            return None
            
        self._respect_rate_limit()
        
        url = f"{self.base_url}/forecast.json"
        params = {
            'key': self.api_key,
            'q': f"{lat},{lon}",
            'days': min(days, 3),  # Free tier limited to 3 days
            'aqi': 'no',
            'alerts': 'no'
        }
        
        try:
            response = requests.get(url, params=params)
            response.raise_for_status()
            data = response.json()
            
            # Process the forecast data
            processed_data = self._process_forecast_data(data)
            
            # Cache the results
            self.cache[cache_key] = {
                'timestamp': current_time,
                'data': processed_data
            }
            
            logger.info(f"Retrieved weather forecast for ({lat}, {lon}): {len(processed_data.get('forecast', []))} forecast periods")
            return processed_data
            
        except requests.RequestException as e:
            logger.error(f"WeatherAPI.com forecast request failed: {e}")
            return None
    
    def _process_forecast_data(self, raw_data):
        """Process raw forecast API response into a cleaner format"""
        try:
            location = raw_data['location']
            forecast_days = raw_data['forecast']['forecastday']
            
            forecast_list = []
            for day_data in forecast_days:
                date = day_data['date']
                day = day_data['day']
                astro = day_data['astro']
                
                # Process hourly data
                hourly_forecasts = []
                for hour_data in day_data.get('hour', []):
                    hourly_forecasts.append({
                        'time': hour_data['time'],
                        'time_epoch': hour_data['time_epoch'],
                        'temp': hour_data['temp_c'],
                        'feels_like': hour_data['feelslike_c'],
                        'condition': hour_data['condition']['text'],
                        'icon': f"https:{hour_data['condition']['icon']}",
                        'wind_speed': hour_data['wind_kph'] / 3.6,
                        'wind_degree': hour_data['wind_degree'],
                        'humidity': hour_data['humidity'],
                        'cloud': hour_data['cloud'],
                        'precip_mm': hour_data['precip_mm'],
                        'chance_of_rain': hour_data.get('chance_of_rain', 0),
                        'uv_index': hour_data.get('uv', 0)
                    })
                
                forecast_list.append({
                    'date': date,
                    'date_epoch': day_data['date_epoch'],
                    'max_temp': day['maxtemp_c'],
                    'min_temp': day['mintemp_c'],
                    'avg_temp': day['avgtemp_c'],
                    'max_wind': day['maxwind_kph'] / 3.6,
                    'total_precip': day['totalprecip_mm'],
                    'avg_humidity': day['avghumidity'],
                    'condition': day['condition']['text'],
                    'icon': f"https:{day['condition']['icon']}",
                    'uv_index': day.get('uv', 0),
                    'sunrise': astro['sunrise'],
                    'sunset': astro['sunset'],
                    'hourly': hourly_forecasts
                })
            
            return {
                'location': location['name'],
                'region': location['region'],
                'country': location['country'],
                'timezone': location['tz_id'],
                'forecast': forecast_list,
                'timestamp': datetime.now().isoformat(),
                'data_source': 'weatherapi'
            }
        except (KeyError, TypeError, IndexError) as e:
            logger.error(f"Error processing forecast data: {e}")
            return {
                'forecast': [],
                'error': 'Failed to process forecast data',
                'data_source': 'error'
            }
    
    def _process_weather_data(self, raw_data):
        """Process raw API response into a cleaner format"""
        try:
            # WeatherAPI.com has different structure than OpenWeatherMap
            location = raw_data['location']
            current = raw_data['current']
            condition = current['condition']
            
            weather = {
                'temp': current['temp_c'],
                'feels_like': current['feelslike_c'],
                'humidity': current['humidity'],
                'pressure': current['pressure_mb'],
                'wind_speed': current['wind_kph'] / 3.6,  # Convert km/h to m/s
                'wind_direction': current['wind_degree'],
                'wind_dir_compass': current['wind_dir'],
                'clouds': current['cloud'],
                'weather_id': condition['code'],
                'main': condition['text'],
                'description': condition['text'],
                'icon': condition['icon'],
                'icon_url': f"https:{condition['icon']}",
                'visibility': current['vis_km'] * 1000,  # Convert to meters
                'uv_index': current['uv'],
                'gust_speed': current['gust_kph'] / 3.6,  # Convert to m/s
                'precipitation': current['precip_mm'],
                'is_day': current['is_day'] == 1,
                'timezone': location['tz_id'],
                'local_time': location['localtime'],
                'city_name': location['name'],
                'region': location['region'],
                'country': location['country'],
                'timestamp': datetime.now().isoformat(),
                'data_source': 'weatherapi'
            }
            
            # Add astro data if available
            if 'astro' in raw_data.get('forecast', {}).get('forecastday', [{}])[0]:
                astro = raw_data['forecast']['forecastday'][0]['astro']
                weather['sunrise'] = self._convert_time_to_timestamp(astro['sunrise'], location['localtime_epoch'])
                weather['sunset'] = self._convert_time_to_timestamp(astro['sunset'], location['localtime_epoch'])
            
            return weather
        except (KeyError, TypeError, IndexError) as e:
            logger.error(f"Error processing weather data: {e}")
            return {
                'temp': 0,
                'description': 'Unknown',
                'error': 'Failed to process data',
                'data_source': 'error'
            }
    
    def _convert_time_to_timestamp(self, time_str, reference_timestamp):
        """Convert time string like '06:30 AM' to unix timestamp using reference date"""
        # This is a simplified approach - we'd need proper datetime handling in a real app
        try:
            # Just return the reference timestamp as WeatherAPI provides strings not timestamps
            # In a real app you'd parse the time string and convert it properly
            return reference_timestamp
        except Exception as e:
            logger.error(f"Error converting time: {e}")
            return None


class WeatherManager:
    """Manages weather data for the city model"""
    
    def __init__(self, city_model):
        self.city = city_model
        self.weather_api = WeatherAPI()
        self.city_weather = None
        self.city_forecast = None
        self.last_update_time = 0
    
    def update_weather(self):
        """Update weather data for the city and its areas"""
        # First, get weather for city center
        self.city_weather = self.weather_api.get_current_weather(
            self.city.center['lat'], 
            self.city.center['lon']
        )
        
        # Get forecast for city center
        self.city_forecast = self.weather_api.get_forecast(
            self.city.center['lat'],
            self.city.center['lon'],
            days=3
        )
        
        if self.city_weather:
            self.city.weather = self.city_weather
            self.last_update_time = time.time()
            
            # Store forecast in city model
            if self.city_forecast:
                self.city.weather_forecast = self.city_forecast
            
            # Now get area-specific weather
            for area in self.city.areas:
                area_weather = self.weather_api.get_current_weather(
                    area['lat'], area['lon']
                )
                if area_weather:
                    area['weather'] = area_weather
                
                # Get area-specific forecast
                area_forecast = self.weather_api.get_forecast(
                    area['lat'], area['lon'], days=3
                )
                if area_forecast:
                    area['weather_forecast'] = area_forecast
        
        return self.city_weather
    
    def get_weather_for_area(self, area_name):
        """Get weather for a specific area"""
        area = next((a for a in self.city.areas if a['name'] == area_name), None)
        if not area or 'weather' not in area:
            return self.city_weather  # Fall back to city weather
        return area['weather']
    
    def get_forecast_for_area(self, area_name):
        """Get forecast for a specific area"""
        area = next((a for a in self.city.areas if a['name'] == area_name), None)
        if not area or 'weather_forecast' not in area:
            return self.city_forecast  # Fall back to city forecast
        return area['weather_forecast']
