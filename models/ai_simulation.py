import os
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from prophet import Prophet
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import StandardScaler
import joblib
import logging
import networkx as nx
from pathlib import Path

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create model cache directory if it doesn't exist
MODEL_CACHE_DIR = Path("models/cache")
MODEL_CACHE_DIR.mkdir(exist_ok=True, parents=True)

class TrafficAIModel:
    """AI model for traffic predictions using Prophet and RandomForest"""
    
    def __init__(self, city_model, cache_enabled=True):
        self.city = city_model
        self.cache_enabled = cache_enabled
        self.prophet_models = {}  # Store one model per area
        self.rf_model = None
        self.road_graph = None
        self.scaler = StandardScaler()
        self._initialize_graph()
    
    def _initialize_graph(self):
        """Initialize a road network graph for traffic flow calculations"""
        self.road_graph = nx.DiGraph()
        
        # Add nodes (areas)
        for area in self.city.areas:
            self.road_graph.add_node(area['name'], 
                                     traffic_index=area.get('traffic_index', 0.5),
                                     population=area.get('population', 0))
        
        # Add edges (roads)
        for road in self.city.roads:
            self.road_graph.add_edge(road['start'], road['end'], 
                                    capacity=road['capacity'], 
                                    current_load=road['current_load'])
            
            # Add reverse direction if the road is bidirectional
            if road.get('bidirectional', True):
                self.road_graph.add_edge(road['end'], road['start'], 
                                        capacity=road['capacity'], 
                                        current_load=road['current_load'])
        
        logger.info(f"Initialized traffic network graph with {len(self.road_graph.nodes)} nodes and {len(self.road_graph.edges)} edges")
    
    def _generate_synthetic_historical_data(self, area_name):
        """Generate synthetic historical data for an area to train the models"""
        # Create a time series covering the past 30 days at hourly intervals
        end_date = datetime.now()
        start_date = end_date - timedelta(days=30)
        
        date_range = pd.date_range(start=start_date, end=end_date, freq='H')
        df = pd.DataFrame({'ds': date_range})
        
        # Generate synthetic traffic patterns with daily, weekly seasonality and some noise
        hours = df['ds'].dt.hour.values
        days_of_week = df['ds'].dt.dayofweek.values
        
        # Morning and evening peaks on weekdays, more distributed on weekends
        traffic = np.zeros(len(df))
        
        for i, (hour, day) in enumerate(zip(hours, days_of_week)):
            # Weekday pattern (0-4 are weekdays, 5-6 are weekends)
            if day < 5:  # Weekday
                # Morning peak (7-10 AM)
                if 7 <= hour < 10:
                    traffic[i] = 0.7 + 0.2 * np.sin((hour - 7) * np.pi / 3)
                # Evening peak (4-7 PM)
                elif 16 <= hour < 19:
                    traffic[i] = 0.6 + 0.3 * np.sin((hour - 16) * np.pi / 3)
                # Mid-day
                elif 10 <= hour < 16:
                    traffic[i] = 0.4
                # Night
                else:
                    traffic[i] = 0.15 + 0.1 * np.exp(-(hour - 0) ** 2 / 50)
            else:  # Weekend
                # More distributed pattern with a mid-day peak
                if 10 <= hour < 18:
                    traffic[i] = 0.4 + 0.2 * np.sin((hour - 10) * np.pi / 8)
                else:
                    traffic[i] = 0.2 + 0.1 * np.exp(-(hour - 14) ** 2 / 50)
        
        # Add some randomness
        noise = np.random.normal(0, 0.05, size=len(traffic))
        traffic += noise
        
        # Ensure values are between 0 and 1
        traffic = np.clip(traffic, 0, 1)
        
        df['y'] = traffic
        return df
    
    def train_models(self, force_retrain=False):
        """Train or load cached Prophet and Random Forest models"""
        prophet_cache_path = MODEL_CACHE_DIR / "prophet_models.joblib"
        rf_cache_path = MODEL_CACHE_DIR / "random_forest_model.joblib"
        
        # Check if we can load from cache
        if self.cache_enabled and not force_retrain:
            try:
                if prophet_cache_path.exists() and rf_cache_path.exists():
                    self.prophet_models = joblib.load(prophet_cache_path)
                    self.rf_model = joblib.load(rf_cache_path)
                    logger.info("Loaded cached models successfully")
                    return True
            except Exception as e:
                logger.warning(f"Failed to load cached models: {e}")
        
        # Train Prophet models for each area
        logger.info("Training traffic AI models...")
        
        # Train one Prophet model per area for time-based predictions
        for area in self.city.areas:
            area_name = area['name']
            logger.info(f"Training Prophet model for {area_name}")
            
            # Generate synthetic data for this area
            df = self._generate_synthetic_historical_data(area_name)
            
            # Create and fit a Prophet model
            model = Prophet(
                daily_seasonality=True,
                weekly_seasonality=True,
                yearly_seasonality=False,
                changepoint_prior_scale=0.05,
                seasonality_prior_scale=10.0
            )
            model.fit(df)
            self.prophet_models[area_name] = model
        
        # Train a Random Forest model for spatial correlations
        logger.info("Training Random Forest model for spatial traffic correlations")
        X, y = self._prepare_data_for_rf_model()
        self.rf_model = RandomForestRegressor(n_estimators=100, random_state=42)
        self.rf_model.fit(X, y)
        
        # Cache the trained models if enabled
        if self.cache_enabled:
            joblib.dump(self.prophet_models, prophet_cache_path)
            joblib.dump(self.rf_model, rf_cache_path)
            logger.info(f"Cached models saved to {MODEL_CACHE_DIR}")
        
        return True
    
    def _prepare_data_for_rf_model(self):
        """Prepare training data for the Random Forest model"""
        # Extract features from the road graph
        features = []
        targets = []
        
        # Create a synthetic dataset based on the road network
        for road in self.city.roads:
            start_node = self.road_graph.nodes[road['start']]
            end_node = self.road_graph.nodes[road['end']]
            
            # Features: source traffic, destination traffic, capacity, population, hour of day
            for hour in range(24):
                # Morning peak hours increase traffic
                time_factor = 1.5 if 7 <= hour <= 9 else (1.3 if 16 <= hour <= 18 else 1.0)
                
                # Create 20 synthetic samples per road per hour with variations
                for _ in range(20):
                    src_traffic = start_node['traffic_index'] * time_factor * (0.85 + 0.3 * np.random.random())
                    dst_traffic = end_node['traffic_index'] * time_factor * (0.85 + 0.3 * np.random.random())
                    
                    # Feature vector
                    feature = [
                        src_traffic,                           # Source area traffic
                        dst_traffic,                           # Destination area traffic
                        road['capacity'],                      # Road capacity
                        start_node['population'] / 100000,     # Normalized population of source area
                        end_node['population'] / 100000,       # Normalized population of destination area
                        np.sin(2 * np.pi * hour / 24),         # Hour of day (sine)
                        np.cos(2 * np.pi * hour / 24),         # Hour of day (cosine)
                    ]
                    
                    # Target: road load as a function of these features with some noise
                    base_load = road['capacity'] * (
                        0.3 +                                # Base load
                        0.4 * src_traffic +                  # Source area contribution
                        0.3 * dst_traffic                    # Destination area contribution
                    )
                    
                    # Add randomness
                    load = base_load * (0.9 + 0.2 * np.random.random())
                    load = min(road['capacity'], max(0, load))  # Ensure within capacity
                    
                    features.append(feature)
                    targets.append(load)
        
        # Convert to numpy arrays
        X = np.array(features)
        y = np.array(targets)
        
        # Scale features
        self.scaler.fit(X)
        X_scaled = self.scaler.transform(X)
        
        return X_scaled, y
    
    def predict_traffic(self, duration=0, intensity=1.0):
        """Predict traffic for each area and road using the trained models"""
        if not self.prophet_models or not self.rf_model:
            self.train_models()
        
        # Current date and time
        current_time = datetime.now()
        hour_of_day = current_time.hour
        day_of_week = current_time.weekday()
        
        # Future time after duration
        future_time = current_time + timedelta(hours=duration)
        
        # Update area traffic indices
        for area in self.city.areas:
            area_name = area['name']
            
            if duration == 0:
                # For real-time predictions using Prophet model
                if area_name in self.prophet_models:
                    future_df = pd.DataFrame({'ds': [current_time]})
                    forecast = self.prophet_models[area_name].predict(future_df)
                    predicted_value = forecast['yhat'].iloc[0]
                    
                    # Apply a small randomization to avoid stagnant values
                    noise = np.random.normal(0, 0.02)
                    traffic_index = max(0.05, min(1, predicted_value + noise))
                    
                    area['traffic_index'] = round(traffic_index, 2)
                    area['data_source'] = 'ai_model'
                else:
                    # Population-based fallback
                    population_density = area['population'] / 10000
                    time_factor = self._get_time_factor(hour_of_day, day_of_week)
                    estimated_index = min(0.9, max(0.1, (population_density * time_factor * 0.0001)))
                    area['traffic_index'] = round(estimated_index, 2)
                    area['data_source'] = 'synthetic'
            else:
                # For simulation, we predict for the future time and apply intensity factor
                if area_name in self.prophet_models:
                    # Create a future dataframe for both current and future times
                    future_df = pd.DataFrame({'ds': [current_time, future_time]})
                    forecast = self.prophet_models[area_name].predict(future_df)
                    
                    # Get predicted values
                    current_value = forecast['yhat'].iloc[0]
                    future_value = forecast['yhat'].iloc[1]
                    
                    # Calculate the change and apply intensity
                    change = (future_value - current_value) * intensity
                    
                    # Apply change to the current traffic index
                    traffic_index = max(0, min(1, area['traffic_index'] + change))
                    
                    area['traffic_index'] = round(traffic_index, 2)
                    area['data_source'] = 'ai_model'
                else:
                    # Fallback to simpler calculation
                    change = random.uniform(-0.1, 0.2) * intensity * duration / 5
                    new_index = max(0, min(1, area['traffic_index'] + change))
                    area['traffic_index'] = round(new_index, 2)
                    area['data_source'] = 'synthetic'
        
        # Update road loads using the Random Forest model
        for road in self.city.roads:
            start_area = next((a for a in self.city.areas if a['name'] == road['start']), None)
            end_area = next((a for a in self.city.areas if a['name'] == road['end']), None)
            
            if start_area and end_area:
                # Extract features for prediction
                feature = [
                    start_area['traffic_index'],                # Source area traffic
                    end_area['traffic_index'],                  # Destination area traffic
                    road['capacity'],                          # Road capacity
                    start_area['population'] / 100000,         # Normalized population of source area
                    end_area['population'] / 100000,           # Normalized population of destination area
                    np.sin(2 * np.pi * hour_of_day / 24),      # Hour of day (sine)
                    np.cos(2 * np.pi * hour_of_day / 24),      # Hour of day (cosine)
                ]
                
                # Scale feature and predict
                feature_scaled = self.scaler.transform([feature])
                predicted_load = self.rf_model.predict(feature_scaled)[0]
                
                # Apply intensity factor for simulations
                if duration > 0:
                    predicted_load = predicted_load * intensity
                
                # Ensure within capacity
                road['current_load'] = int(max(0, min(road['capacity'], predicted_load)))
                road['data_source'] = 'ai_model'
            else:
                # Fallback to simpler calculation
                if duration == 0:
                    # For real-time, use current value
                    pass
                else:
                    change = random.uniform(-50, 100) * intensity * duration / 5
                    new_load = max(0, min(road['capacity'], road['current_load'] + change))
                    road['current_load'] = int(new_load)
                    road['data_source'] = 'synthetic'
        
        return self.city.get_data()
    
    def _get_time_factor(self, hour, day):
        """Calculate time-based factor for traffic estimation"""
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


class PollutionAIModel:
    """AI model for air quality predictions using ML techniques"""
    
    def __init__(self, city_model, cache_enabled=True):
        self.city = city_model
        self.cache_enabled = cache_enabled
        self.model = None
        self.scaler = StandardScaler()
    
    def train_models(self, force_retrain=False):
        """Train or load cached pollution prediction model"""
        model_cache_path = MODEL_CACHE_DIR / "pollution_model.joblib"
        scaler_cache_path = MODEL_CACHE_DIR / "pollution_scaler.joblib"
        
        # Check if we can load from cache
        if self.cache_enabled and not force_retrain:
            try:
                if model_cache_path.exists() and scaler_cache_path.exists():
                    self.model = joblib.load(model_cache_path)
                    self.scaler = joblib.load(scaler_cache_path)
                    logger.info("Loaded cached pollution model successfully")
                    return True
            except Exception as e:
                logger.warning(f"Failed to load cached pollution model: {e}")
        
        # Train a new model
        logger.info("Training pollution prediction model...")
        
        # Generate synthetic training data
        X, y = self._generate_synthetic_pollution_data()
        
        # Scale features
        X_scaled = self.scaler.fit_transform(X)
        
        # Train Random Forest model
        self.model = RandomForestRegressor(n_estimators=100, random_state=42)
        self.model.fit(X_scaled, y)
        
        # Cache the trained model if enabled
        if self.cache_enabled:
            joblib.dump(self.model, model_cache_path)
            joblib.dump(self.scaler, scaler_cache_path)
            logger.info(f"Cached pollution model saved to {MODEL_CACHE_DIR}")
        
        return True
    
    def _generate_synthetic_pollution_data(self):
        """Generate synthetic pollution data for training"""
        features = []
        targets = []
        
        # Generate data points based on traffic, weather, and other factors
        for _ in range(10000):  # Generate 10,000 synthetic samples
            # Random traffic index (0-1)
            traffic_index = np.random.uniform(0, 1)
            
            # Random temperature (10-40°C)
            temperature = np.random.uniform(10, 40)
            
            # Random humidity (20-90%)
            humidity = np.random.uniform(20, 90)
            
            # Random wind speed (0-30 km/h)
            wind_speed = np.random.uniform(0, 30)
            
            # Random hour of day (0-23)
            hour = np.random.randint(0, 24)
            hour_sin = np.sin(2 * np.pi * hour / 24)
            hour_cos = np.cos(2 * np.pi * hour / 24)
            
            # Random day of week (0-6)
            day_of_week = np.random.randint(0, 7)
            weekday = 1 if day_of_week < 5 else 0
            
            # Random season (0-3: winter, spring, summer, fall)
            season = np.random.randint(0, 4)
            season_sin = np.sin(2 * np.pi * season / 4)
            season_cos = np.cos(2 * np.pi * season / 4)
            
            # Features
            feature = [
                traffic_index,    # Traffic has significant impact
                temperature,      # Higher temperatures can worsen some pollutants
                humidity,         # Affects particle suspension
                wind_speed,       # Wind disperses pollutants
                hour_sin,         # Time of day (sine)
                hour_cos,         # Time of day (cosine)
                weekday,          # Weekday vs weekend
                season_sin,       # Season (sine)
                season_cos        # Season (cosine)
            ]
            
            # Generate AQI based on these factors
            # Traffic is the primary factor, but others contribute
            base_aqi = (
                50 +                                  # Base level
                traffic_index * 100 +                 # Traffic contribution (0-100)
                temperature * 0.5 +                   # Temperature effect
                (humidity - 50) * 0.1 -               # Humidity effect
                wind_speed * 1.5                      # Wind reduces AQI
            )
            
            # Daily pattern - worse in morning and evening
            time_factor = 1.0
            if 7 <= hour <= 10:  # Morning rush
                time_factor = 1.2
            elif 16 <= hour <= 19:  # Evening rush
                time_factor = 1.15
            elif 0 <= hour <= 5:  # Night (better air quality)
                time_factor = 0.8
            
            # Seasonal adjustments
            seasonal_factor = 1.0
            if season == 0:  # Winter (often worse air quality)
                seasonal_factor = 1.2
            elif season == 2:  # Summer (can be better or worse depending on location)
                seasonal_factor = 1.1
            
            # Apply factors
            aqi = base_aqi * time_factor * seasonal_factor
            
            # Add randomness
            aqi = aqi * (0.9 + 0.2 * np.random.random())
            
            # Ensure reasonable AQI range (0-500, with most values under 300)
            aqi = min(500, max(0, aqi))
            
            features.append(feature)
            targets.append(aqi)
        
        # Convert to numpy arrays
        X = np.array(features)
        y = np.array(targets)
        
        return X, y
    
    def predict_pollution(self, duration=0, emission_factor=1.0):
        """Predict air quality for each area using the trained model"""
        if not self.model:
            self.train_models()
        
        # Get weather data from the city model
        city_weather = self.city.weather or {
            'temp_c': 25,
            'humidity': 60,
            'wind_kph': 10
        }
        
        # Current time info
        current_time = datetime.now()
        hour = current_time.hour
        hour_sin = np.sin(2 * np.pi * hour / 24)
        hour_cos = np.cos(2 * np.pi * hour / 24)
        
        day_of_week = current_time.weekday()
        weekday = 1 if day_of_week < 5 else 0
        
        month = current_time.month
        season = (month % 12) // 3
        season_sin = np.sin(2 * np.pi * season / 4)
        season_cos = np.cos(2 * np.pi * season / 4)
        
        # Update AQI for each area
        for area in self.city.areas:
            # Extract features for prediction
            feature = [
                area['traffic_index'],                # Traffic index
                city_weather.get('temp_c', 25),       # Temperature
                city_weather.get('humidity', 60),     # Humidity
                city_weather.get('wind_kph', 10),     # Wind speed
                hour_sin,                            # Hour (sine)
                hour_cos,                            # Hour (cosine)
                weekday,                             # Weekday flag
                season_sin,                          # Season (sine)
                season_cos                           # Season (cosine)
            ]
            
            # Scale feature and predict
            feature_scaled = self.scaler.transform([feature])
            predicted_aqi = self.model.predict(feature_scaled)[0]
            
            if duration > 0:
                # For simulation, apply emission factor and extrapolate based on duration
                current_aqi = area.get('aqi', predicted_aqi)
                
                # Calculate rate of change based on traffic and emission factor
                rate_of_change = (
                    (predicted_aqi - current_aqi) * 0.2 +  # Baseline change
                    area['traffic_index'] * 10 * emission_factor  # Traffic-related change
                )
                
                # Apply change scaled by duration
                new_aqi = current_aqi + (rate_of_change * duration / 5)
                
                # Ensure reasonable bounds
                area['aqi'] = max(0, min(500, round(new_aqi, 1)))
                area['aqi_data_source'] = 'ai_model'
                
                # Update pollutant data if available
                if 'pollutants' in area:
                    self._update_pollutants(area['pollutants'], emission_factor, duration)
            else:
                # For real-time prediction, just use the model output
                area['aqi'] = round(predicted_aqi, 1)
                area['aqi_data_source'] = 'ai_model'
                
                # Generate synthetic pollutant data if not available
                if 'pollutants' not in area:
                    area['pollutants'] = self._generate_pollutants_from_aqi(predicted_aqi)
                    area['pollutants']['synthetic_data'] = True
        
        return self.city.get_data()
    
    def _update_pollutants(self, pollutants, emission_factor, duration):
        """Update individual pollutant values based on the emission factor"""
        # Skip if it's synthetic data or missing
        if not pollutants or pollutants.get('synthetic_data'):
            return
        
        # Update each pollutant
        for pollutant_code in ['pm25', 'pm10', 'o3', 'no2', 'so2', 'co']:
            if pollutant_code in pollutants and 'value' in pollutants[pollutant_code]:
                current_value = pollutants[pollutant_code]['value']
                
                # Different pollutants react differently to emissions
                if pollutant_code in ['pm25', 'pm10']:
                    # Particulate matter highly affected by emissions
                    factor = 1.3
                elif pollutant_code == 'o3':
                    # Ozone forms in sunlight, so temp dependent
                    factor = 1.1
                else:
                    # Other gases
                    factor = 1.0
                
                # Apply change
                rate_of_change = current_value * 0.05 * emission_factor * factor
                new_value = current_value + (rate_of_change * duration / 5)
                
                # Ensure reasonable bounds
                pollutants[pollutant_code]['value'] = max(0, round(new_value, 1))
                pollutants[pollutant_code]['projected'] = True
        
        # Update forecast time
        pollutants['forecast_time'] = datetime.now().isoformat()
        pollutants['forecast_hours'] = duration
    
    def _generate_pollutants_from_aqi(self, aqi):
        """Generate synthetic pollutant data based on AQI value"""
        # Generate reasonable values for each pollutant based on the overall AQI
        pollutants = {
            'pm25': {
                'name': 'PM2.5',
                'value': aqi * 0.6,
                'unit': 'μg/m³'
            },
            'pm10': {
                'name': 'PM10',
                'value': aqi * 1.2,
                'unit': 'μg/m³'
            },
            'o3': {
                'name': 'Ozone',
                'value': aqi * 0.5,
                'unit': 'μg/m³'
            },
            'no2': {
                'name': 'Nitrogen Dioxide',
                'value': aqi * 0.4,
                'unit': 'μg/m³'
            },
            'time': datetime.now().isoformat(),
            'synthetic_data': True
        }
        
        # Set dominant pollutant (usually PM2.5 or PM10)
        if aqi > 150:
            pollutants['dominant'] = 'pm25'
        elif aqi > 100:
            pollutants['dominant'] = 'pm10'
        elif aqi > 50:
            pollutants['dominant'] = 'o3'
        else:
            pollutants['dominant'] = 'pm25'
        
        return pollutants
