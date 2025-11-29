import os
import json
import pandas as pd
import numpy as np
import logging
from datetime import datetime, timedelta
from pathlib import Path
from prophet import Prophet
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error
import joblib

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create directories if they don't exist
HISTORICAL_DATA_DIR = Path("data/historical")
HISTORICAL_DATA_DIR.mkdir(exist_ok=True, parents=True)

MODEL_CACHE_DIR = Path("models/cache")
MODEL_CACHE_DIR.mkdir(exist_ok=True, parents=True)

class ForecastingService:
    """Service for forecasting traffic and pollution using historical data and AI models"""
    
    def __init__(self, city_model):
        self.city = city_model
        self.prophet_models = {}
        self.rf_model = None
        self.data_loaded = False
        self.historical_data = {}
    
    def _load_historical_data(self):
        """Load historical data from storage"""
        try:
            # Look for historical data files
            for area in self.city.areas:
                area_file = HISTORICAL_DATA_DIR / f"{area['name'].replace(' ', '_')}.csv"
                
                if area_file.exists():
                    # Load data if it exists
                    df = pd.read_csv(area_file)
                    # Ensure datetime is parsed correctly
                    df['timestamp'] = pd.to_datetime(df['timestamp'])
                    self.historical_data[area['name']] = df
                else:
                    # Initialize empty dataframe if no data exists
                    self.historical_data[area['name']] = pd.DataFrame(columns=['timestamp', 'traffic_index', 'aqi'])
            
            self.data_loaded = True
            logger.info(f"Loaded historical data for {len(self.historical_data)} areas")
            
        except Exception as e:
            logger.error(f"Error loading historical data: {e}")
            self.data_loaded = False
    
    def save_current_data(self):
        """Save current city state to historical data"""
        if not self.data_loaded:
            self._load_historical_data()
        
        try:
            timestamp = datetime.now()
            
            # For each area, save its current traffic and AQI data
            for area in self.city.areas:
                area_name = area['name']
                
                # Get or create dataframe for this area
                if area_name in self.historical_data:
                    df = self.historical_data[area_name]
                else:
                    df = pd.DataFrame(columns=['timestamp', 'traffic_index', 'aqi'])
                
                # Add current data point
                new_row = {
                    'timestamp': timestamp,
                    'traffic_index': area.get('traffic_index', None),
                    'aqi': area.get('aqi', None)
                }
                
                # Append to dataframe
                df = pd.concat([df, pd.DataFrame([new_row])], ignore_index=True)
                
                # Remove duplicates and sort
                df = df.drop_duplicates(subset=['timestamp']).sort_values('timestamp')
                
                # Update in-memory data
                self.historical_data[area_name] = df
                
                # Save to file
                output_file = HISTORICAL_DATA_DIR / f"{area_name.replace(' ', '_')}.csv"
                df.to_csv(output_file, index=False)
            
            logger.info(f"Saved current data to historical storage at {timestamp}")
            return True
            
        except Exception as e:
            logger.error(f"Error saving current data: {e}")
            return False
    
    def _train_prophet_model(self, area_name, metric='traffic_index'):
        """Train a Prophet model for a specific area and metric"""
        if not self.data_loaded:
            self._load_historical_data()
            
        if area_name not in self.historical_data:
            logger.warning(f"No historical data for area {area_name}")
            return None
            
        df = self.historical_data[area_name]
        
        # Check if we have enough data (at least 24 data points)
        if len(df) < 24:
            logger.warning(f"Insufficient data for {area_name} - generating synthetic data")
            # Generate synthetic data for training
            return self._train_with_synthetic_data(area_name, metric)
            
        # Prepare dataframe for Prophet (needs 'ds' and 'y' columns)
        prophet_df = df.rename(columns={'timestamp': 'ds', metric: 'y'}).dropna(subset=['y'])
        
        if len(prophet_df) < 10:  # Still not enough valid data points
            logger.warning(f"Not enough valid {metric} data points for {area_name}")
            return self._train_with_synthetic_data(area_name, metric)
            
        try:
            # Create and fit Prophet model
            model = Prophet(
                daily_seasonality=True,
                weekly_seasonality=True,
                seasonality_mode='multiplicative',
                interval_width=0.95,
                changepoint_prior_scale=0.05
            )
            model.fit(prophet_df)
            
            key = f"{area_name}_{metric}"
            self.prophet_models[key] = model
            
            # Cache the model
            model_path = MODEL_CACHE_DIR / f"prophet_{key.replace(' ', '_')}.joblib"
            joblib.dump(model, model_path)
            
            logger.info(f"Trained Prophet model for {area_name} - {metric}")
            return model
            
        except Exception as e:
            logger.error(f"Error training Prophet model for {area_name}: {e}")
            return self._train_with_synthetic_data(area_name, metric)
    
    def _train_with_synthetic_data(self, area_name, metric):
        """Train a model using synthetic data when real data is insufficient"""
        # Get area details
        area = next((a for a in self.city.areas if a['name'] == area_name), None)
        if not area:
            return None
            
        # Generate synthetic time series based on current value and known patterns
        now = datetime.now()
        start_date = now - timedelta(days=60)  # Generate 60 days of history
        dates = pd.date_range(start=start_date, end=now, freq='H')
        
        # Get current value
        current_value = area.get(metric, 0.5 if metric == 'traffic_index' else 100)
        
        # Generate synthetic data with daily and weekly patterns
        synthetic_data = []
        for timestamp in dates:
            hour = timestamp.hour
            day = timestamp.dayofweek  # 0-6 (Monday-Sunday)
            
            # Base value - slightly randomize around current value
            base = current_value * np.random.normal(1, 0.1)
            
            # Daily pattern
            if 7 <= hour <= 10:  # Morning peak
                daily_factor = 1.3 if day < 5 else 1.1  # Stronger on weekdays
            elif 16 <= hour <= 19:  # Evening peak
                daily_factor = 1.4 if day < 5 else 1.2  # Stronger on weekdays
            elif 11 <= hour <= 15:  # Mid-day
                daily_factor = 1.1
            elif 20 <= hour <= 23:  # Evening
                daily_factor = 0.9
            else:  # Night
                daily_factor = 0.6
                
            # Apply factors
            value = base * daily_factor
            
            # Ensure value is reasonable
            if metric == 'traffic_index':
                value = max(0.05, min(1.0, value))
            else:  # aqi
                value = max(30, min(300, value))
                
            synthetic_data.append({
                'timestamp': timestamp,
                metric: value
            })
            
        # Create dataframe and add to historical data
        df = pd.DataFrame(synthetic_data)
        
        # If we have any real data, append it
        if area_name in self.historical_data and not self.historical_data[area_name].empty:
            real_df = self.historical_data[area_name][['timestamp', metric]].dropna()
            df = pd.concat([df, real_df])
            
        # Remove duplicates and sort
        df = df.drop_duplicates(subset=['timestamp']).sort_values('timestamp')
        
        # Rename for Prophet
        prophet_df = df.rename(columns={'timestamp': 'ds', metric: 'y'})
        
        try:
            # Train Prophet model with synthetic + real data
            model = Prophet(
                daily_seasonality=True,
                weekly_seasonality=True,
                seasonality_mode='multiplicative',
                interval_width=0.95
            )
            model.fit(prophet_df)
            
            key = f"{area_name}_{metric}"
            self.prophet_models[key] = model
            
            logger.info(f"Trained Prophet model for {area_name} with synthetic data")
            return model
            
        except Exception as e:
            logger.error(f"Error training Prophet model with synthetic data: {e}")
            return None
    
    def forecast_traffic(self, area_name, hours=24):
        """Generate traffic forecast for a specific area"""
        # Get the area data
        area = next((a for a in self.city.areas if a['name'] == area_name), None)
        if not area:
            return None
        
        # Get current traffic index
        current_traffic = area.get('traffic_index', 0.5)
        
        # Generate simple pattern-based forecast
        predictions = []
        now = datetime.now()
        
        for hour in range(hours):
            future_time = now + timedelta(hours=hour)
            hour_of_day = future_time.hour
            day_of_week = future_time.weekday()
            
            # Apply time-based patterns
            if 7 <= hour_of_day <= 10:  # Morning peak
                factor = 1.3 if day_of_week < 5 else 1.1
            elif 16 <= hour_of_day <= 19:  # Evening peak
                factor = 1.4 if day_of_week < 5 else 1.2
            elif 11 <= hour_of_day <= 15:  # Midday
                factor = 1.1
            elif 20 <= hour_of_day <= 23:  # Evening
                factor = 0.9
            else:  # Night
                factor = 0.6
            
            # Add some randomness
            value = current_traffic * factor * np.random.uniform(0.9, 1.1)
            value = max(0.05, min(1.0, value))
            
            predictions.append({
                'timestamp': future_time.isoformat(),
                'traffic_index': round(value, 2)
            })
        
        return predictions
    
    def forecast_air_quality(self, area_name, hours=24):
        """Generate air quality forecast for a specific area"""
        # Get the area data
        area = next((a for a in self.city.areas if a['name'] == area_name), None)
        if not area:
            return None
        
        # Get current AQI
        current_aqi = area.get('aqi', 100)
        
        # Generate simple pattern-based forecast
        predictions = []
        now = datetime.now()
        
        for hour in range(hours):
            future_time = now + timedelta(hours=hour)
            hour_of_day = future_time.hour
            
            # AQI typically higher during day, lower at night
            if 6 <= hour_of_day <= 18:  # Day
                factor = 1.1
            else:  # Night
                factor = 0.9
            
            # Add some randomness
            value = current_aqi * factor * np.random.uniform(0.95, 1.05)
            value = max(30, min(300, value))
            
            predictions.append({
                'timestamp': future_time.isoformat(),
                'aqi': round(value, 1)
            })
        
        return predictions
    
    def get_area_forecast(self, area_name, hours=24):
        """Get combined traffic and AQI forecasts for an area"""
        # Get the area data
        area = next((a for a in self.city.areas if a['name'] == area_name), None)
        if not area:
            return None
        
        # Fetch individual forecasts
        traffic_forecast = self.forecast_traffic(area_name, hours)
        aqi_forecast = self.forecast_air_quality(area_name, hours)
        
        # Combine the forecasts into a single timeline
        predictions = []
        
        # Create a merged timeline
        if traffic_forecast and aqi_forecast:
            for i in range(min(len(traffic_forecast), len(aqi_forecast))):
                predictions.append({
                    'timestamp': traffic_forecast[i]['timestamp'],
                    'traffic_index': traffic_forecast[i]['traffic_index'],
                    'aqi': aqi_forecast[i]['aqi']
                })
        elif traffic_forecast:
            predictions = [{'timestamp': p['timestamp'], 'traffic_index': p['traffic_index']} for p in traffic_forecast]
        elif aqi_forecast:
            predictions = [{'timestamp': p['timestamp'], 'aqi': p['aqi']} for p in aqi_forecast]
        
        if not predictions:
            return None
            
        return {
            'area_name': area_name,
            'forecast_generated': datetime.now().isoformat(),
            'forecast_hours': hours,
            'predictions': predictions
        }
    
    def get_city_forecast(self, hours=24, top_areas=5):
        """Get combined traffic and AQI forecasts for the top areas in the city"""
        if not self.data_loaded:
            self._load_historical_data()
        
        try:
            # Get forecasts for priority areas
            area_forecasts = []
            
            # Get top areas by traffic
            sorted_by_traffic = sorted(self.city.areas, key=lambda a: a.get('traffic_index', 0), reverse=True)[:top_areas]
            
            for area in sorted_by_traffic:
                try:
                    forecast = self.get_area_forecast(area['name'], hours)
                    if forecast:
                        area_forecasts.append(forecast)
                except Exception as e:
                    logger.error(f"Error getting forecast for {area['name']}: {e}")
                    continue
            
            if not area_forecasts:
                # Return empty but valid structure
                return {
                    'city_name': self.city.name,
                    'forecast_generated': datetime.now().isoformat(),
                    'forecast_hours': hours,
                    'area_forecasts': []
                }
            
            return {
                'city_name': self.city.name,
                'forecast_generated': datetime.now().isoformat(),
                'forecast_hours': hours,
                'area_forecasts': area_forecasts
            }
        
        except Exception as e:
            logger.error(f"Error generating city forecast: {e}")
            return {
                'city_name': self.city.name,
                'forecast_generated': datetime.now().isoformat(),
                'forecast_hours': hours,
                'area_forecasts': []
            }
