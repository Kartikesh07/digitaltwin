import json
import random
import os
from datetime import datetime

class CityModel:
    def __init__(self, name):
        self.name = name
        self.areas = [
            {'name': 'Koramangala', 'lat': 12.9352, 'lon': 77.6245, 'population': 150000, 'traffic_index': 0.7},
            {'name': 'Indiranagar', 'lat': 12.9784, 'lon': 77.6408, 'population': 120000, 'traffic_index': 0.8},
            {'name': 'Whitefield', 'lat': 12.9698, 'lon': 77.7499, 'population': 180000, 'traffic_index': 0.9},
            {'name': 'Electronic City', 'lat': 12.8399, 'lon': 77.6770, 'population': 100000, 'traffic_index': 0.6},
            {'name': 'MG Road', 'lat': 12.9758, 'lon': 77.6066, 'population': 90000, 'traffic_index': 0.85},
            {'name': 'Jayanagar', 'lat': 12.9299, 'lon': 77.5933, 'population': 160000, 'traffic_index': 0.65},
        ]
        self.roads = [
            {'start': 'Koramangala', 'end': 'Indiranagar', 'capacity': 1000, 'current_load': 700},
            {'start': 'Indiranagar', 'end': 'Whitefield', 'capacity': 800, 'current_load': 700},
            {'start': 'Koramangala', 'end': 'Electronic City', 'capacity': 1200, 'current_load': 900},
            {'start': 'MG Road', 'end': 'Indiranagar', 'capacity': 900, 'current_load': 800},
            {'start': 'MG Road', 'end': 'Jayanagar', 'capacity': 850, 'current_load': 500},
        ]
        self.center = {'lat': 12.9716, 'lon': 77.5946}  # Center of Bengaluru
        self.weather = None  # Will be populated with weather data
        
    def get_data(self):
        """Get a copy of the city data for API responses with traffic index validation"""
        # Ensure traffic indices are realistic based on city characteristics
        self._validate_traffic_indices()
        
        return {
            'name': self.name,
            'areas': self.areas.copy(),
            'roads': self.roads.copy(),
            'weather': self.weather
        }
    
    def _validate_traffic_indices(self):
        """Ensure traffic indices are realistic and consistent with TomTom visualization"""
        for area in self.areas:
            # Set minimum traffic based on area characteristics
            min_traffic = self._calculate_min_traffic(area)
            
            # Fix any zero or unrealistically low values
            if area['traffic_index'] < min_traffic:
                area['traffic_index'] = min_traffic
                area['traffic_source'] = 'adjusted'  # Mark as adjusted
                
            # Ensure the traffic index is properly rounded for display
            area['traffic_index'] = round(area['traffic_index'], 2)
    
    def _calculate_min_traffic(self, area):
        """Calculate minimum traffic index based on area characteristics"""
        # Base minimum (even rural areas have some traffic)
        min_traffic = 0.05
        
        # Population-based adjustment (larger populations = more baseline traffic)
        if area.get('population', 0) > 500000:
            min_traffic = 0.15
        elif area.get('population', 0) > 100000:
            min_traffic = 0.10
        
        # Time-based adjustment
        current_hour = datetime.now().hour
        is_rush_hour = (7 <= current_hour <= 10) or (16 <= current_hour <= 19)
        if is_rush_hour:
            min_traffic += 0.05
        
        return min_traffic
        
    def update_traffic(self, area_name, new_index):
        """Update traffic index for an area"""
        for area in self.areas:
            if area['name'] == area_name:
                area['traffic_index'] = new_index
                return True
        return False
    
    def update_road_load(self, start, end, new_load):
        """Update traffic load on a road"""
        for road in self.roads:
            if road['start'] == start and road['end'] == end:
                road['current_load'] = new_load
                return True
        return False
