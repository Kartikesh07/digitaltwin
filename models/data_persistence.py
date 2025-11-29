import json
import os
import time
from datetime import datetime
import logging
from pathlib import Path

# Setup logging
logger = logging.getLogger(__name__)

class DataPersistence:
    """Handles persistence of API data to JSON files for future use"""
    
    def __init__(self, data_dir="data"):
        """Initialize with path to data directory"""
        # Create data directory if it doesn't exist
        self.data_dir = Path(data_dir)
        os.makedirs(self.data_dir, exist_ok=True)
        
        # Define file paths
        self.traffic_file = self.data_dir / "traffic_data.json"
        self.pollution_file = self.data_dir / "pollution_data.json"
        self.weather_file = self.data_dir / "weather_data.json"
        
        # Track last update times
        self.last_updates = {
            'traffic': 0,
            'pollution': 0,
            'weather': 0
        }
        
        logger.info(f"Data persistence initialized. Data directory: {self.data_dir}")
    
    def save_traffic_data(self, data):
        """Save traffic data to JSON file"""
        self._save_data(self.traffic_file, data, 'traffic')
    
    def save_pollution_data(self, data):
        """Save pollution data to JSON file"""
        self._save_data(self.pollution_file, data, 'pollution')
    
    def save_weather_data(self, data):
        """Save weather data to JSON file"""
        self._save_data(self.weather_file, data, 'weather')
    
    def _save_data(self, file_path, data, data_type):
        """Generic method to save data with timestamps"""
        try:
            current_time = time.time()
            
            # Prepare data with metadata
            persistent_data = {
                "data": data,
                "metadata": {
                    "timestamp": current_time,
                    "datetime": datetime.now().isoformat(),
                    "source": f"{data_type}_api"
                }
            }
            
            # Save to file
            with open(file_path, 'w') as f:
                json.dump(persistent_data, f, indent=2)
            
            self.last_updates[data_type] = current_time
            logger.info(f"Saved {data_type} data to {file_path}")
            
        except Exception as e:
            logger.error(f"Error saving {data_type} data: {e}")
    
    def load_traffic_data(self):
        """Load traffic data from JSON file"""
        return self._load_data(self.traffic_file)
    
    def load_pollution_data(self):
        """Load pollution data from JSON file"""
        return self._load_data(self.pollution_file)
    
    def load_weather_data(self):
        """Load weather data from JSON file"""
        return self._load_data(self.weather_file)
    
    def _load_data(self, file_path):
        """Generic method to load data from file"""
        if not file_path.exists():
            logger.warning(f"Data file {file_path} does not exist")
            return None
        
        try:
            with open(file_path, 'r') as f:
                persistent_data = json.load(f)
            
            # Update last update time
            data_type = file_path.stem.split('_')[0]  # Extract data type from filename
            if data_type in self.last_updates:
                self.last_updates[data_type] = persistent_data.get('metadata', {}).get('timestamp', 0)
            
            logger.info(f"Loaded data from {file_path}")
            return persistent_data.get('data')
            
        except Exception as e:
            logger.error(f"Error loading data from {file_path}: {e}")
            return None
    
    def should_update(self, data_type, interval):
        """Check if data should be updated based on interval"""
        current_time = time.time()
        last_update = self.last_updates.get(data_type, 0)
        return (current_time - last_update) >= interval
