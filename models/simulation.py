import random
import math
import requests
import os
import time
from datetime import datetime
import logging
from models.ai_simulation import TrafficAIModel, PollutionAIModel

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class TomTomAPI:
    """Client for TomTom API traffic services"""
    
    def __init__(self, api_key=None):
        self.api_key = api_key or os.environ.get('TOMTOM_API_KEY')
        if not self.api_key:
            logger.warning("TomTom API key not found. Please set the TOMTOM_API_KEY environment variable.")
        self.base_url = "https://api.tomtom.com/traffic/services/4"
        self.last_request_time = 0
        self.min_request_interval = 1  # Minimum seconds between requests to respect rate limits
    
    def _respect_rate_limit(self):
        """Ensure we don't exceed API rate limits"""
        current_time = time.time()
        elapsed = current_time - self.last_request_time
        if elapsed < self.min_request_interval:
            time.sleep(self.min_request_interval - elapsed)
        self.last_request_time = time.time()
    
    def get_traffic_flow(self, lat, lon, radius=1000):
        """
        Get traffic flow data around a specific point
        
        Args:
            lat: Latitude of the center point
            lon: Longitude of the center point
            radius: Radius in meters to search for traffic data
            
        Returns:
            Traffic flow data or None if API call fails
        """
        if not self.api_key:
            logger.warning("Cannot make TomTom API call: No API key available")
            return None
            
        self._respect_rate_limit()
        
        url = f"{self.base_url}/flowSegmentData/absolute/10/json"
        params = {
            'key': self.api_key,
            'point': f"{lat},{lon}",
            'radius': radius
        }
        
        try:
            response = requests.get(url, params=params)
            response.raise_for_status()
            return response.json()
        except requests.RequestException as e:
            logger.error(f"TomTom API request failed: {e}")
            return None
    
    def get_incidents(self, lat, lon, radius=5000):
        """
        Get traffic incidents data around a specific point
        
        Args:
            lat: Latitude of the center point
            lon: Longitude of the center point
            radius: Radius in meters to search for incidents
            
        Returns:
            Traffic incidents data or None if API call fails
        """
        if not self.api_key:
            logger.warning("Cannot make TomTom API call: No API key available")
            return None
            
        self._respect_rate_limit()
        
        url = f"{self.base_url}/incidentDetails/s3/json"
        params = {
            'key': self.api_key,
            'point': f"{lat},{lon}",
            'radius': radius,
            'fields': '{incidents{type,geometry{type,coordinates},properties{iconCategory,magnitude,events{description,code},startTime,endTime,from,to,length,delay,roadNumbers}}}'
        }
        
        try:
            response = requests.get(url, params=params)
            response.raise_for_status()
            return response.json()
        except requests.RequestException as e:
            logger.error(f"TomTom API request failed: {e}")
            return None
    
    def calculate_traffic_index(self, flow_data):
        """Calculate a normalized traffic index (0-1) from TomTom flow data"""
        # This is the primary calculation for real traffic data
        if not flow_data or 'flowSegmentData' not in flow_data:
            logger.warning("No flow data available from TomTom API")
            return None
            
        try:
            # Extract relevant traffic data
            data = flow_data['flowSegmentData']
            
            # Check for important fields
            if 'currentSpeed' not in data or 'freeFlowSpeed' not in data:
                logger.warning("Missing speed data in TomTom response")
                return None
                
            # If confidence is too low, don't use this data
            confidence = data.get('confidence', 0)
            if confidence < 0.7:
                logger.warning(f"Low confidence traffic data: {confidence}")
                return None
                
            # Calculate index based on currentSpeed vs freeFlowSpeed
            current_speed = data.get('currentSpeed', 0)
            free_flow_speed = data.get('freeFlowSpeed', 1)  # Avoid division by zero
            
            # Add debug logging
            logger.info(f"TomTom data - currentSpeed: {current_speed}, freeFlowSpeed: {free_flow_speed}, confidence: {confidence}")
            
            if free_flow_speed <= 0:
                logger.warning("Free flow speed is zero or negative, cannot calculate ratio")
                return None
                
            # Traffic index formula: ratio of slowing compared to free flow
            # 1.0 = completely congested, 0.0 = free flowing traffic
            ratio = 1 - (current_speed / free_flow_speed)
            
            # Secondary calculation using travel time when available
            if 'currentTravelTime' in data and 'freeFlowTravelTime' in data:
                current_travel = data['currentTravelTime']
                free_flow_travel = data['freeFlowTravelTime'] 
                
                # Calculate a second ratio based on travel time
                if free_flow_travel > 0:
                    time_ratio = (current_travel - free_flow_travel) / free_flow_travel
                    # Blend the two signals, with more weight to the speed ratio
                    ratio = (ratio * 0.7) + (min(1, time_ratio) * 0.3)
            
            # Apply minimum threshold and normalize
            MIN_TRAFFIC_INDEX = 0.05
            return max(MIN_TRAFFIC_INDEX, min(1, ratio))
            
        except (KeyError, TypeError) as e:
            logger.error(f"Error calculating traffic index: {e}")
            return None


class AirQualityAPI:
    """Client for World Air Quality Index (WAQI) API - completely free alternative"""
    
    def __init__(self, api_key=None):
        self.api_key = api_key or os.environ.get('WAQI_API_TOKEN')
        if not self.api_key:
            logger.warning("WAQI API token not found. Please set the WAQI_API_TOKEN environment variable.")
        self.base_url = "https://api.waqi.info"
        self.last_request_time = 0
        self.min_request_interval = 1  # Minimum seconds between requests to respect rate limits
    
    def _respect_rate_limit(self):
        """Ensure we don't exceed API rate limits"""
        current_time = time.time()
        elapsed = current_time - self.last_request_time
        if elapsed < self.min_request_interval:
            time.sleep(self.min_request_interval - elapsed)
        self.last_request_time = time.time()
    
    def get_air_pollution(self, lat, lon):
        """
        Get current air pollution data for a location
        
        Args:
            lat: Latitude of the location
            lon: Longitude of the location
            
        Returns:
            Air quality data or None if API call fails
        """
        if not self.api_key:
            logger.warning("Cannot make WAQI API call: No API token available")
            return None
            
        self._respect_rate_limit()
        
        # WAQI API has a geo-based endpoint that takes lat/lon
        url = f"{self.base_url}/feed/geo:{lat};{lon}/"
        params = {
            'token': self.api_key
        }
        
        try:
            response = requests.get(url, params=params)
            response.raise_for_status()
            return response.json()
        except requests.RequestException as e:
            logger.error(f"WAQI API request failed: {e}")
            return None
    
    def calculate_aqi_from_response(self, api_response):
        """
        Extract AQI from WAQI API response
        
        Args:
            api_response: Response from WAQI API
            
        Returns:
            AQI value or None if invalid data
        """
        if not api_response or api_response.get('status') != 'ok' or 'data' not in api_response:
            return None
            
        try:
            # WAQI provides AQI directly
            data = api_response['data']
            
            # If the station is too far, data might not be reliable
            if data.get('status') == 'error':
                logger.warning(f"No nearby station found: {data.get('message', 'Unknown error')}")
                return None
                
            # Extract the AQI value
            aqi = data.get('aqi')
            
            # Verify we have a valid numeric AQI
            if aqi is None or not isinstance(aqi, (int, float)):
                return None
                
            return aqi
            
        except (KeyError, TypeError) as e:
            logger.error(f"Error calculating AQI from response: {e}")
            return None

    def get_pollutant_data(self, api_response):
        """
        Extract detailed pollutant data from WAQI API response
        
        Args:
            api_response: Response from WAQI API
            
        Returns:
            Dictionary of pollutant data or empty dict if invalid
        """
        if not api_response or api_response.get('status') != 'ok' or 'data' not in api_response:
            return {}
            
        try:
            data = api_response['data']
            pollutants = {}
            
            # Extract individual air quality components if available
            if 'iaqi' in data:
                iaqi = data['iaqi']
                
                # Common pollutants and their units
                pollutant_map = {
                    'pm25': {'name': 'PM2.5', 'unit': 'μg/m³'},
                    'pm10': {'name': 'PM10', 'unit': 'μg/m³'},
                    'o3': {'name': 'Ozone', 'unit': 'μg/m³'},
                    'no2': {'name': 'Nitrogen Dioxide', 'unit': 'μg/m³'},
                    'so2': {'name': 'Sulfur Dioxide', 'unit': 'μg/m³'},
                    'co': {'name': 'Carbon Monoxide', 'unit': 'mg/m³'}
                }
                
                # Extract each pollutant if available
                for code, info in pollutant_map.items():
                    if code in iaqi and 'v' in iaqi[code]:
                        value = iaqi[code]['v']
                        pollutants[code] = {
                            'name': info['name'],
                            'value': value,
                            'unit': info['unit']
                        }
                
                # Get dominant pollutant if available
                if 'dominentpol' in data:
                    pollutants['dominant'] = data['dominentpol']
            
            # Add time information if available
            if 'time' in data and 'iso' in data['time']:
                pollutants['time'] = data['time']['iso']
            
            return pollutants
            
        except (KeyError, TypeError) as e:
            logger.error(f"Error extracting pollutant data: {e}")
            return {}

    def get_station_name(self, api_response):
        """
        Extract station name from API response for logging/display
        
        Args:
            api_response: Response from WAQI API
            
        Returns:
            Station name or None
        """
        if not api_response or api_response.get('status') != 'ok' or 'data' not in api_response:
            return None
            
        try:
            data = api_response['data']
            if 'city' in data:
                return data['city'].get('name')
            return None
        except (KeyError, TypeError):
            return None


class TrafficSimulation:
    def __init__(self, city_model):
        self.city = city_model
        self.tomtom_api = TomTomAPI()
        self.last_real_data_time = 0
        self.real_data_cache = {}  # Cache to store real data and reduce API calls
        self.cache_lifetime = 300  # Cache lifetime in seconds (5 minutes)
        self.ai_model = TrafficAIModel(city_model)
        
        # Try to preload AI models in the background
        try:
            self.ai_model.train_models()
        except Exception as e:
            logger.warning(f"Failed to preload AI traffic models: {e}")
    
    def _get_real_traffic_data(self, area):
        """Get real traffic data for a specific area, using cache if available"""
        cache_key = area['name']
        current_time = time.time()
        
        # Check if we have fresh cached data
        if (cache_key in self.real_data_cache and 
            current_time - self.real_data_cache[cache_key]['timestamp'] < self.cache_lifetime):
            cached_data = self.real_data_cache[cache_key]['data']
            logger.info(f"Using cached traffic data for {area['name']}: {cached_data}")
            return cached_data
        
        # Get fresh data from API
        traffic_index = None
        if self.tomtom_api.api_key:  # Only try API if we have a key
            # Try with multiple radius values to ensure we get data
            for radius in [1000, 1500, 2000]:
                flow_data = self.tomtom_api.get_traffic_flow(area['lat'], area['lon'], radius=radius)
                traffic_index = self.tomtom_api.calculate_traffic_index(flow_data)
                
                if traffic_index is not None:
                    # Log successful data retrieval
                    logger.info(f"Retrieved real traffic data for {area['name']}: {traffic_index} (radius: {radius}m)")
                    break
            
            if traffic_index is not None:
                # Update cache
                self.real_data_cache[cache_key] = {
                    'timestamp': current_time,
                    'data': traffic_index
                }
                self.last_real_data_time = current_time
            else:
                # If API call failed, use an estimated value based on population density
                population_density = area['population'] / 10000
                time_factor = self._get_time_factor()
                
                # Calculate minimum traffic based on area characteristics and time
                min_traffic = 0.05  # Base minimum
                if area['population'] > 500000:
                    min_traffic = 0.15
                elif area['population'] > 100000:
                    min_traffic = 0.10
                
                # Apply time factor to get estimated traffic index
                estimated_index = min(0.9, max(min_traffic, (population_density * time_factor * 0.0001)))
                
                logger.warning(f"Using estimated traffic for {area['name']}: {estimated_index}")
                
                # Store in cache with shorter lifetime
                self.real_data_cache[cache_key] = {
                    'timestamp': current_time,
                    'data': estimated_index,
                    'estimated': True
                }
                self.last_real_data_time = current_time
                
                return estimated_index
        else:
            # Generate realistic synthetic data based on area attributes and time
            population_density = area['population'] / 10000
            time_factor = self._get_time_factor()
            estimated_index = min(0.9, max(0.1, (population_density * time_factor * 0.0001)))
            logger.info(f"Generated synthetic traffic for {area['name']}: {estimated_index}")
            traffic_index = estimated_index
            
        return traffic_index
    
    def _get_time_factor(self):
        """Calculate time-based factor for traffic estimation"""
        now = datetime.now()
        hour = now.hour
        day = now.weekday()  # 0-6 (Monday-Sunday)
        
        # Rush hours have higher traffic
        if (7 <= hour <= 10) or (16 <= hour <= 19):
            time_factor = 2.0 if day < 5 else 1.5  # Weekdays vs weekend
        elif 11 <= hour <= 15:
            time_factor = 1.2 if day < 5 else 1.4  # Mid-day
        elif 20 <= hour <= 23:
            time_factor = 0.8  # Evening
        else:
            time_factor = 0.5  # Late night/early morning
            
        return time_factor

    def run_simulation(self, duration=1, intensity=1):
        """Run a traffic simulation with real-time data where possible
        
        Args:
            duration: Simulation duration (hours)
            intensity: Traffic intensity factor (1 is normal)
            
        Returns:
            Updated city data
        """
        # Log simulation start
        if duration == 0:
            logger.info("Fetching real-time traffic data only (no simulation)")
        else:
            logger.info(f"Starting traffic simulation: duration={duration}h, intensity={intensity}")
        
        # Check if we can use the TomTom API for real-time data
        using_real_data = self.tomtom_api.api_key is not None
        
        if using_real_data and duration == 0:
            # For real-time data without simulation, use traditional approach
            # Update area traffic indices
            for area in self.city.areas:
                # Try to get real-time traffic data
                real_index = self._get_real_traffic_data(area)
                
                if real_index is not None:
                    area['traffic_index'] = round(real_index, 2)
                    area['data_source'] = 'tomtom'
            
            # Update road loads based on connected areas
            for road in self.city.roads:
                # Find the areas this road connects
                start_area = next((a for a in self.city.areas if a['name'] == road['start']), None)
                end_area = next((a for a in self.city.areas if a['name'] == road['end']), None)
                
                if start_area and end_area:
                    # Calculate road load based on the average traffic index of connected areas
                    avg_traffic = (start_area['traffic_index'] + end_area['traffic_index']) / 2
                    
                    # Convert traffic index to road load (0-1 index to actual vehicles)
                    # More sophisticated model: base load + variable component
                    base_load = road['capacity'] * 0.3  # At least 30% of capacity is always used
                    variable_load = road['capacity'] * 0.7 * avg_traffic  # Up to 70% varies with traffic
                    
                    # Apply intensity factor and randomness
                    random_factor = random.uniform(0.85, 1.15)  # ±15% randomness
                    new_load = (base_load + variable_load) * intensity * random_factor
                    
                    # Ensure within capacity
                    road['current_load'] = int(max(0, min(road['capacity'], new_load)))
                    
                    # Add source info
                    if start_area.get('data_source') == 'tomtom' or end_area.get('data_source') == 'tomtom':
                        road['data_source'] = 'mixed'
                    else:
                        road['data_source'] = 'synthetic'
                else:
                    # Fallback if areas not found
                    change = random.uniform(-100, 200) * intensity * duration
                    new_load = max(0, min(road['capacity'], road['current_load'] + change))
                    road['current_load'] = int(new_load)
                    road['data_source'] = 'synthetic'
        else:
            # For simulations or when we don't have TomTom data, use the AI model
            try:
                # Use AI model for traffic prediction
                self.ai_model.predict_traffic(duration, intensity)
            except Exception as e:
                logger.error(f"AI traffic model failed: {e}. Falling back to traditional simulation.")
                # Fall back to original simulation code
                # Update area traffic indices
                for area in self.city.areas:
                    # Try to get real-time traffic data
                    real_index = self._get_real_traffic_data(area) if using_real_data else None
                    
                    if real_index is not None:
                        if duration == 0:
                            # For real-time view, use actual data without modification
                            area['traffic_index'] = round(real_index, 2)
                        else:
                            # For simulation, apply intensity factor
                            modified_index = real_index * intensity
                            area['traffic_index'] = round(max(0, min(1, modified_index)), 2)
                        area['data_source'] = 'tomtom'
                    else:
                        # Fall back to synthetic data generation
                        if duration == 0:
                            # For real-time, use current value without change
                            pass
                        else:
                            # For simulation, apply changes
                            change = random.uniform(-0.1, 0.2) * intensity * duration
                            new_index = max(0, min(1, area['traffic_index'] + change))
                            area['traffic_index'] = round(new_index, 2)
                        area['data_source'] = 'synthetic'
            
            # Update road loads based on connected areas
            for road in self.city.roads:
                # Find the areas this road connects
                start_area = next((a for a in self.city.areas if a['name'] == road['start']), None)
                end_area = next((a for a in self.city.areas if a['name'] == road['end']), None)
                
                if start_area and end_area:
                    # Calculate road load based on the average traffic index of connected areas
                    avg_traffic = (start_area['traffic_index'] + end_area['traffic_index']) / 2
                    
                    # Convert traffic index to road load (0-1 index to actual vehicles)
                    # More sophisticated model: base load + variable component
                    base_load = road['capacity'] * 0.3  # At least 30% of capacity is always used
                    variable_load = road['capacity'] * 0.7 * avg_traffic  # Up to 70% varies with traffic
                    
                    # Apply intensity factor and randomness
                    random_factor = random.uniform(0.85, 1.15)  # ±15% randomness
                    new_load = (base_load + variable_load) * intensity * random_factor
                    
                    # Ensure within capacity
                    road['current_load'] = int(max(0, min(road['capacity'], new_load)))
                    
                    # Add source info
                    if start_area.get('data_source') == 'tomtom' or end_area.get('data_source') == 'tomtom':
                        road['data_source'] = 'mixed'
                    else:
                        road['data_source'] = 'synthetic'
                else:
                    # Fallback if areas not found
                    change = random.uniform(-100, 200) * intensity * duration
                    new_load = max(0, min(road['capacity'], road['current_load'] + change))
                    road['current_load'] = int(new_load)
                    road['data_source'] = 'synthetic'
        
        # Ensure no zero traffic indices in the final results
        # This ensures consistency with the TomTom traffic layer visualization
        for area in self.city.areas:
            if area['traffic_index'] == 0:
                # Apply minimum threshold based on city characteristics
                min_traffic = 0.05
                
                # Adjust minimum based on population and connected roads
                if area.get('population', 0) > 100000:  # High population
                    min_traffic = 0.1
                
                # Connected to busy roads?
                connected_roads = [r for r in self.city.roads if r['start'] == area['name'] or r['end'] == area['name']]
                if any(r['current_load'] > 0.5 * r['capacity'] for r in connected_roads):
                    min_traffic = max(min_traffic, 0.15)  # Higher minimum for areas with busy connected roads
                
                area['traffic_index'] = min_traffic
                area['traffic_adjusted'] = True  # Mark as adjusted for debugging
                logger.info(f"Adjusted zero traffic index for {area['name']} to {min_traffic}")
        
        # Log simulation completion
        has_real_data = any(area.get('data_source') == 'tomtom' for area in self.city.areas)
        has_ai_data = any(area.get('data_source') == 'ai_model' for area in self.city.areas)
        
        if has_real_data:
            logger.info("Traffic simulation complete. Using real TomTom data")
        elif has_ai_data:
            logger.info("Traffic simulation complete. Using AI model predictions")
        else:
            logger.info("Traffic simulation complete. Using synthetic data only")
        
        return self.city.get_data()


class PollutionSimulation:
    def __init__(self, city_model):
        self.city = city_model
        self.air_quality_api = AirQualityAPI()
        self.last_real_data_time = 0
        self.real_data_cache = {}  # Cache to store real AQI data
        self.cache_lifetime = 3600  # Cache lifetime in seconds (1 hour, as AQI changes less frequently)
        self.ai_model = PollutionAIModel(city_model)
        
        # Try to preload AI models in the background
        try:
            self.ai_model.train_models()
        except Exception as e:
            logger.warning(f"Failed to preload AI pollution models: {e}")
        
        # Initialize pollution levels for each area
        for area in self.city.areas:
            # Try to get real AQI first, fall back to random
            aqi = self._get_real_air_quality_data(area)
            if aqi is None:
                aqi = random.randint(50, 150)  # Random fallback
            area['aqi'] = aqi
    
    def _get_real_air_quality_data(self, area):
        """Get real air quality data for a specific area, using cache if available"""
        cache_key = area['name']
        current_time = time.time()
        
        # Check if we have fresh cached data
        if (cache_key in self.real_data_cache and 
            current_time - self.real_data_cache[cache_key]['timestamp'] < self.cache_lifetime):
            cache_data = self.real_data_cache[cache_key]
            # Also restore pollutant data from cache
            if 'pollutants' in cache_data:
                area['pollutants'] = cache_data['pollutants']
            return cache_data['data']
        
        # Get fresh data from API
        aqi = None
        pollutants = {}
        
        if self.air_quality_api.api_key:  # Only try API if we have a key
            api_response = self.air_quality_api.get_air_pollution(area['lat'], area['lon'])
            aqi = self.air_quality_api.calculate_aqi_from_response(api_response)
            
            # Get detailed pollutant data
            pollutants = self.air_quality_api.get_pollutant_data(api_response)
            
            if aqi is not None:
                # Store pollutant data in the area
                area['pollutants'] = pollutants
                
                # Update cache with both AQI and pollutants
                self.real_data_cache[cache_key] = {
                    'timestamp': current_time,
                    'data': aqi,
                    'pollutants': pollutants
                }
                self.last_real_data_time = current_time
                
                # Get station name for better logging
                station = self.air_quality_api.get_station_name(api_response) or 'nearby station'
                logger.info(f"Retrieved real air quality data for {area['name']}: AQI {aqi} from {station}")
                
                # Log pollutant details
                if pollutants:
                    dominant = pollutants.get('dominant', 'unknown')
                    pm25 = pollutants.get('pm25', {}).get('value', 'N/A')
                    logger.info(f"  Dominant pollutant: {dominant}, PM2.5: {pm25}")
                
                # Store reference station for display
                area['aqi_station'] = station
            
        return aqi
    
    def run_simulation(self, duration=1, emission_factor=1):
        """Run a pollution simulation with real-time data where possible
        
        Args:
            duration: Simulation duration (hours)
            emission_factor: Pollution emission factor (1 is normal)
            
        Returns:
            Updated city data with pollution metrics
        """
        # Log simulation start
        if duration == 0:
            logger.info("Fetching real-time air quality data only (no simulation)")
        else:
            logger.info(f"Starting pollution simulation: duration={duration}h, emission_factor={emission_factor}")
        
        # Check if we can use the WAQI API
        using_real_data = self.air_quality_api.api_key is not None
        
        if using_real_data and duration == 0:
            # For real-time data without simulation, try to get real API data first
            for area in self.city.areas:
                # Try to get real-time air quality data
                real_aqi = self._get_real_air_quality_data(area)
                
                if real_aqi is not None:
                    area['aqi'] = real_aqi
                    area['aqi_data_source'] = 'waqi'
                    area['pollution_confidence'] = 'high'
                    # Keep pollutant values as reported, no projection
                    if 'pollutants' in area:
                        for pollutant_code in ['pm25', 'pm10', 'no2', 'o3', 'so2', 'co']:
                            if pollutant_code in area['pollutants'] and 'projected' in area['pollutants'][pollutant_code]:
                                del area['pollutants'][pollutant_code]['projected']
                        
                        if 'forecast_time' in area['pollutants']:
                            del area['pollutants']['forecast_time']
                        if 'forecast_hours' in area['pollutants']:
                            del area['pollutants']['forecast_hours']
        else:
            # For simulations or when we don't have WAQI data, use the AI model
            try:
                # Use AI model for pollution prediction
                self.ai_model.predict_pollution(duration, emission_factor)
            except Exception as e:
                logger.error(f"AI pollution model failed: {e}. Falling back to traditional simulation.")
                # Fall back to original simulation code
                # Update AQI and pollutant data for each area
                for area in self.city.areas:
                    # Try to get real-time air quality data
                    real_aqi = self._get_real_air_quality_data(area) if using_real_data else None
                    
                    if real_aqi is not None:
                        if duration == 0:
                            # For real-time view, use actual data without modification
                            area['aqi'] = real_aqi
                            area['aqi_data_source'] = 'waqi'
                            area['pollution_confidence'] = 'high'
                            
                            # Keep pollutant values as reported, no projection
                            if 'pollutants' in area:
                                for pollutant_code in ['pm25', 'pm10', 'no2', 'o3', 'so2', 'co']:
                                    if pollutant_code in area['pollutants'] and 'projected' in area['pollutants'][pollutant_code]:
                                        del area['pollutants'][pollutant_code]['projected']
                                
                                if 'forecast_time' in area['pollutants']:
                                    del area['pollutants']['forecast_time']
                                if 'forecast_hours' in area['pollutants']:
                                    del area['pollutants']['forecast_hours']
                        else:
                            # For simulation, apply factors
                            # Get traffic contribution (more traffic = more pollution)
                            traffic_factor = area['traffic_index'] * emission_factor
                            
                            # Start with real AQI but allow emission_factor and traffic to influence it
                            # For forecasting: Base value + adjustments scaled by duration
                            base_weight = 1 / (1 + 0.2 * duration)  # Base weight decreases with longer durations
                            traffic_weight = 1 - base_weight  # Traffic influence increases with longer durations
                            
                            # Calculate new AQI
                            new_aqi = (real_aqi * base_weight) + (real_aqi * traffic_weight * traffic_factor)
                            area['aqi'] = round(new_aqi, 1)
                            area['aqi_data_source'] = 'waqi'
                            area['pollution_confidence'] = 'high'
                            
                            # Adjust pollutant values based on the same factors
                            if 'pollutants' in area:
                                pollutants = area['pollutants']
                                for pollutant_code in ['pm25', 'pm10', 'no2', 'o3', 'so2', 'co']:
                                    if pollutant_code in pollutants and 'value' in pollutants[pollutant_code]:
                                        current_value = pollutants[pollutant_code]['value']
                                        # Adjust value based on emission factor and traffic
                                        new_value = (current_value * base_weight) + (current_value * traffic_weight * traffic_factor)
                                        pollutants[pollutant_code]['value'] = round(new_value, 1)
                                        # Add projected flag to indicate this is a simulated future value
                                        pollutants[pollutant_code]['projected'] = True
                            
                            # Update forecast timestamp
                            if 'time' in pollutants:
                                pollutants['forecast_time'] = datetime.now().isoformat()
                                pollutants['forecast_hours'] = duration
                    else:
                        # Fall back to synthetic data generation
                        traffic_contribution = area['traffic_index'] * 50 * emission_factor
                        environmental_factor = random.uniform(0.8, 1.2)
                        current_aqi = area.get('aqi', 100)
                        new_aqi = (current_aqi * 0.7) + (traffic_contribution * environmental_factor * 0.3)
                        area['aqi'] = round(new_aqi, 1)
                        area['aqi_data_source'] = 'synthetic'
                        
                        # Generate synthetic pollutant data if not available
                        if 'pollutants' not in area:
                            # Create reasonable default values that correlate with the AQI
                            area['pollutants'] = {
                                'pm25': {'name': 'PM2.5', 'value': round(new_aqi * 0.8, 1), 'unit': 'μg/m³', 'synthetic': True},
                                'pm10': {'name': 'PM10', 'value': round(new_aqi * 1.5, 1), 'unit': 'μg/m³', 'synthetic': True},
                                'no2': {'name': 'Nitrogen Dioxide', 'value': round(new_aqi * 0.6, 1), 'unit': 'μg/m³', 'synthetic': True},
                                'dominant': 'pm25',
                                'time': datetime.now().isoformat(),
                                'synthetic_data': True
                            }
                        
                        # Add data quality indicator based on traffic data source
                        if area.get('data_source') == 'tomtom':
                            area['pollution_confidence'] = 'medium'  # Real traffic but estimated pollution
                        else:
                            area['pollution_confidence'] = 'low'  # Fully synthetic
        
        # Log simulation completion
        has_real_data = any(area.get('aqi_data_source') == 'waqi' for area in self.city.areas)
        has_ai_data = any(area.get('aqi_data_source') == 'ai_model' for area in self.city.areas)
        
        if has_real_data:
            logger.info("Pollution simulation complete. Using real WAQI data")
        elif has_ai_data:
            logger.info("Pollution simulation complete. Using AI model predictions")
        else:
            logger.info("Pollution simulation complete. Using synthetic data only")
        
        return self.city.get_data()
        if has_real_data:
            logger.info("Pollution simulation complete. Using real WAQI data")
        elif has_ai_data:
            logger.info("Pollution simulation complete. Using AI model predictions")
        else:
            logger.info("Pollution simulation complete. Using synthetic data only")
        
        return self.city.get_data()
