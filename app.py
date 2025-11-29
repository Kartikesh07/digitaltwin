from flask import Flask, render_template, jsonify, request, send_from_directory
from flask_cors import CORS
import json
import os
import logging
from datetime import datetime

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

from models.city_model import CityModel
from models.simulation import TrafficSimulation, PollutionSimulation
from models.weather import WeatherManager
from models.data_persistence import DataPersistence
from models.chatbot import ChatbotService
from models.forecasting import ForecastingService
from models.disaster_alerts import DisasterAlertService
from models.analysis_service import AnalysisService
from models.news_service import NewsService

app = Flask(__name__, static_folder="frontend/dist", static_url_path="")
CORS(app, resources={r"/api/*": {"origins": "*"}})  # Configure CORS for all API routes

# Load configuration from file
with open('config.json', 'r') as f:
    config_data = json.load(f)

# Initialize persistence
data_persistence = DataPersistence()

# Initialize city model
city_model = CityModel('Bengaluru')
traffic_sim = TrafficSimulation(city_model)
pollution_sim = PollutionSimulation(city_model)
weather_manager = WeatherManager(city_model)
chatbot_service = ChatbotService()
forecast_service = ForecastingService(city_model)
disaster_alert_service = DisasterAlertService()
analysis_service = AnalysisService()
news_service = NewsService()

# Set data update intervals (in seconds)
TRAFFIC_UPDATE_INTERVAL = 300  # 5 minutes
POLLUTION_UPDATE_INTERVAL = 600  # 10 minutes
WEATHER_UPDATE_INTERVAL = 1800  # 30 minutes

# Load any existing data on startup
def load_persisted_data():
    # Load traffic data
    traffic_data = data_persistence.load_traffic_data()
    if traffic_data:
        # Apply to city model if we have it
        for i, area_data in enumerate(traffic_data.get('areas', [])):
            if i < len(city_model.areas) and 'traffic_index' in area_data:
                city_model.areas[i]['traffic_index'] = area_data['traffic_index']
                city_model.areas[i]['data_source'] = 'persisted'
    
    # Load pollution data
    pollution_data = data_persistence.load_pollution_data()
    if pollution_data:
        # Apply to city model
        for i, area_data in enumerate(pollution_data.get('areas', [])):
            if i < len(city_model.areas) and 'aqi' in area_data:
                city_model.areas[i]['aqi'] = area_data['aqi']
                if 'pollutants' in area_data:
                    city_model.areas[i]['pollutants'] = area_data['pollutants']
                city_model.areas[i]['aqi_data_source'] = 'persisted'
    
    # Load weather data
    weather_data = data_persistence.load_weather_data()
    if weather_data:
        # Apply to city model
        city_model.weather = weather_data.get('weather')
        # Also load area-specific weather if available
        for i, area_data in enumerate(weather_data.get('areas', [])):
            if i < len(city_model.areas) and 'weather' in area_data:
                city_model.areas[i]['weather'] = area_data['weather']

# Load data on startup
load_persisted_data()

@app.route('/')
def serve():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/api/city_data', methods=['GET'])
def get_city_data():
    """Get current city data, including traffic, weather, and pollution"""
    try:
        # Check if we need to update traffic data
        if data_persistence.should_update('traffic', TRAFFIC_UPDATE_INTERVAL):
            # Get fresh traffic data
            for area in city_model.areas:
                if 'data_source' in area:
                    del area['data_source']  # Clear old source flag to force refresh
        
            # Force refresh of real-time traffic data
            traffic_data = traffic_sim.run_simulation(0, 1)  # Duration=0 means no simulation changes
            # Save to JSON file
            data_persistence.save_traffic_data(traffic_data)
        
        # Check if we need to update pollution data
        if data_persistence.should_update('pollution', POLLUTION_UPDATE_INTERVAL):
            # Get fresh pollution data
            for area in city_model.areas:
                if 'aqi_data_source' in area:
                    del area['aqi_data_source']  # Clear old source flag to force refresh
                    
            # Force refresh of real-time pollution data
            pollution_data = pollution_sim.run_simulation(0, 1)  # No simulation, just fresh data
            # Save to JSON file
            data_persistence.save_pollution_data(pollution_data)
        
        # Check if we need to update weather data
        if data_persistence.should_update('weather', WEATHER_UPDATE_INTERVAL):
            # Update weather data
            weather_manager.update_weather()
            # Save to JSON file
            weather_data = {
                'weather': city_model.weather,
                'areas': [{'name': area['name'], 'weather': area.get('weather')} for area in city_model.areas if 'weather' in area]
            }
            data_persistence.save_weather_data(weather_data)
        
        return jsonify(city_model.get_data())
    except Exception as e:
        logger.error(f"Error getting city data: {e}")
        return jsonify({'error': 'Failed to retrieve city data'}), 500

@app.route('/api/news_highlights', methods=['GET'])
def get_news_highlights():
    """Get AI-analyzed news highlights for the city."""
    try:
        highlights = news_service.get_news_highlights()
        return jsonify(highlights)
    except Exception as e:
        logger.error(f"Error getting news highlights: {e}")
        return jsonify({'error': 'Failed to retrieve news highlights'}), 500

@app.route('/api/real_time_data')
def real_time_data():
    """Get real-time data only, with no simulation effects"""
    # Check if we need to update traffic data
    if data_persistence.should_update('traffic', TRAFFIC_UPDATE_INTERVAL):
        # Get fresh traffic data
        for area in city_model.areas:
            if 'data_source' in area:
                del area['data_source']  # Clear old source flag to force refresh
        
        # Force refresh of real-time traffic data
        traffic_data = traffic_sim.run_simulation(0, 1)  # Duration=0 means no simulation changes
        # Save to JSON file
        data_persistence.save_traffic_data(traffic_data)
    
    # Check if we need to update pollution data
    if data_persistence.should_update('pollution', POLLUTION_UPDATE_INTERVAL):
        # Get fresh pollution data
        for area in city_model.areas:
            if 'aqi_data_source' in area:
                del area['aqi_data_source']  # Clear old source flag to force refresh
                
        # Force refresh of real-time pollution data
        pollution_data = pollution_sim.run_simulation(0, 1)  # No simulation, just fresh data
        # Save to JSON file
        data_persistence.save_pollution_data(pollution_data)
    
    # Check if we need to update weather data
    if data_persistence.should_update('weather', WEATHER_UPDATE_INTERVAL):
        # Update weather data
        weather_manager.update_weather()
        # Save to JSON file
        weather_data = {
            'weather': city_model.weather,
            'areas': [{'name': area['name'], 'weather': area.get('weather')} for area in city_model.areas if 'weather' in area]
        }
        data_persistence.save_weather_data(weather_data)
    
    return jsonify(city_model.get_data())

@app.route('/api/weather_data')
def weather_data():
    """Get just the weather data"""
    # Check if we need to update weather
    if data_persistence.should_update('weather', WEATHER_UPDATE_INTERVAL):
        weather_manager.update_weather()
        # Save to JSON file
        weather_data_dict = {
            'weather': city_model.weather,
            'weather_forecast': getattr(city_model, 'weather_forecast', None),
            'areas': [{'name': area['name'], 'weather': area.get('weather'), 'weather_forecast': area.get('weather_forecast')} for area in city_model.areas if 'weather' in area]
        }
        data_persistence.save_weather_data(weather_data_dict)
    
    return jsonify({
        'city_weather': city_model.weather,
        'city_forecast': getattr(city_model, 'weather_forecast', None),
        'area_weather': {area['name']: area.get('weather') for area in city_model.areas if 'weather' in area},
        'area_forecasts': {area['name']: area.get('weather_forecast') for area in city_model.areas if 'weather_forecast' in area}
    })

@app.route('/api/forecast/weather/<area_name>', methods=['GET'])
def get_weather_forecast(area_name):
    """Get weather forecast for a specific area"""
    try:
        # Handle city-wide forecast
        if area_name.lower() == 'city':
            # Update weather if needed
            if data_persistence.should_update('weather', WEATHER_UPDATE_INTERVAL):
                weather_manager.update_weather()
            
            forecast = getattr(city_model, 'weather_forecast', None)
            if not forecast:
                return jsonify({'forecast': [], 'error': 'No forecast data available'}), 200
            return jsonify(forecast)
        
        # Handle area-specific forecast
        area = next((a for a in city_model.areas if a['name'] == area_name), None)
        if not area:
            return jsonify({'error': f'Area {area_name} not found'}), 404
        
        # Update weather if needed
        if data_persistence.should_update('weather', WEATHER_UPDATE_INTERVAL):
            weather_manager.update_weather()
        
        # Get forecast for the area
        forecast = area.get('weather_forecast')
        if not forecast:
            # Fall back to city forecast
            forecast = getattr(city_model, 'weather_forecast', None)
            if not forecast:
                return jsonify({'forecast': [], 'error': 'No forecast data available'}), 200
            
        return jsonify(forecast)
    except Exception as e:
        logger.error(f"Error getting weather forecast: {e}")
        return jsonify({'forecast': [], 'error': f'Failed to get forecast: {str(e)}'}), 200

@app.route('/api/area_analysis', methods=['POST'])
def get_area_analysis():
    """Get AI-powered analysis for a specific area"""
    try:
        area_data = request.json
        if not area_data or 'name' not in area_data:
            return jsonify({'error': 'Invalid area data provided'}), 400
        
        analysis_text = analysis_service.get_area_analysis(area_data)
        return jsonify({'analysis': analysis_text})
    except Exception as e:
        logger.error(f"Error getting area analysis: {e}")
        return jsonify({'error': 'Failed to generate area analysis'}), 500

@app.route('/api/run_traffic_simulation', methods=['POST'])
def run_traffic_simulation_endpoint():
    """Runs a traffic simulation"""
    params = request.json
    duration = params.get('duration', 1)
    intensity = params.get('intensity', 1)
    
    # When duration=0, just refresh data without simulation
    if duration == 0:
        # Check if we should update based on interval
        should_update = data_persistence.should_update('traffic', TRAFFIC_UPDATE_INTERVAL)
        
        if should_update:
            # Just refresh real-time traffic data without modifying it
            for area in city_model.areas:
                if 'data_source' in area:
                    del area['data_source']  # Clear old source flag to force refresh
                    
            results = traffic_sim.run_simulation(0, 1)  # No simulation, just get fresh data
            # Save to JSON file
            data_persistence.save_traffic_data(results)
        else:
            # Use existing data
            results = city_model.get_data()
    else:
        # Run actual simulation with provided parameters
        results = traffic_sim.run_simulation(duration, intensity)
        # We don't save simulation results as they're not "real" data
        
    return jsonify(results)

@app.route('/api/run_pollution_simulation', methods=['POST'])
def run_pollution_simulation():
    params = request.json
    duration = params.get('duration', 1)
    emission_factor = params.get('emission_factor', 1)
    
    # When duration=0, just refresh data without simulation
    if duration == 0:
        # Check if we should update based on interval
        should_update = data_persistence.should_update('pollution', POLLUTION_UPDATE_INTERVAL)
        
        if should_update:
            # Just refresh real-time air quality data without modifying it
            for area in city_model.areas:
                if 'aqi_data_source' in area:
                    del area['aqi_data_source']  # Clear old source flag to force refresh
                    
            results = pollution_sim.run_simulation(0, 1)  # No simulation, just get fresh data
            # Save to JSON file
            data_persistence.save_pollution_data(results)
        else:
            # Use existing data
            results = city_model.get_data()
    else:
        # Run actual simulation with provided parameters
        results = pollution_sim.run_simulation(duration, emission_factor)
        # We don't save simulation results as they're not "real" data
        
    return jsonify(results)

@app.route('/api/config')
def get_config():
    """Return client-safe configuration values"""
    return jsonify({
        "tomtom_api_key": config_data.get("tomtom_api_key", "")
    })

@app.route('/api/chatbot', methods=['POST'])
def chatbot():
    try:
        data = request.json
        query = data.get('query', '')
        
        if not query.strip():
            return jsonify({'text': 'Please provide a valid query.'}), 400
        
        chatbot_service = ChatbotService()
        response = chatbot_service.get_response(query)
        return jsonify(response)
    except Exception as e:
        logger.error(f"Error in chatbot endpoint: {e}")
        return jsonify({'text': 'Sorry, I encountered an error processing your request.'}), 500

@app.route('/api/forecast/city', methods=['GET'])
def get_city_forecast():
    """Get forecast for the entire city"""
    try:
        hours = request.args.get('hours', 24, type=int)
        top_areas = request.args.get('top_areas', 5, type=int)
        
        # Limit the range to be reasonable
        hours = max(6, min(168, hours))
        top_areas = max(3, min(10, top_areas))
        
        logger.info(f"Generating city forecast for {hours} hours, {top_areas} areas")
        
        # Use a simple timeout approach
        import signal
        
        def timeout_handler(signum, frame):
            raise TimeoutError("Forecast generation timed out")
        
        # Set timeout (only on Unix systems)
        try:
            signal.signal(signal.SIGALRM, timeout_handler)
            signal.alarm(10)  # 10 second timeout
            
            forecast = forecast_service.get_city_forecast(hours=hours, top_areas=top_areas)
            
            signal.alarm(0)  # Cancel alarm
            
            if not forecast or not forecast.get('area_forecasts'):
                logger.warning("No forecast data generated")
                return jsonify({
                    'city_name': city_model.name,
                    'forecast_generated': datetime.now().isoformat(),
                    'forecast_hours': hours,
                    'area_forecasts': []
                })
            
            return jsonify(forecast)
            
        except (AttributeError, ValueError):
            # Windows doesn't support SIGALRM, just run without timeout
            forecast = forecast_service.get_city_forecast(hours=hours, top_areas=top_areas)
            
            if not forecast or not forecast.get('area_forecasts'):
                logger.warning("No forecast data generated")
                return jsonify({
                    'city_name': city_model.name,
                    'forecast_generated': datetime.now().isoformat(),
                    'forecast_hours': hours,
                    'area_forecasts': []
                })
            
            return jsonify(forecast)
            
    except TimeoutError:
        logger.error("Forecast generation timed out")
        return jsonify({
            'city_name': city_model.name,
            'forecast_generated': datetime.now().isoformat(),
            'forecast_hours': hours,
            'area_forecasts': [],
            'error': 'Forecast generation timed out'
        })
    except Exception as e:
        logger.error(f"Error generating city forecast: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            'city_name': city_model.name,
            'forecast_generated': datetime.now().isoformat(),
            'forecast_hours': hours,
            'area_forecasts': [],
            'error': str(e)
        })

@app.route('/api/forecast/area/<area_name>', methods=['GET'])
def get_area_forecast(area_name):
    """Get forecast for a specific area"""
    try:
        # Check if area exists
        area = next((a for a in city_model.areas if a['name'] == area_name), None)
        if not area:
            logger.warning(f"Area not found: {area_name}")
            return jsonify({'error': f'Area {area_name} not found'}), 404
            
        hours = request.args.get('hours', 24, type=int)
        hours = max(6, min(168, hours))
        
        logger.info(f"Generating forecast for {area_name} ({hours} hours)")
        
        # Generate forecast directly without complex model training
        forecast = forecast_service.get_area_forecast(area_name, hours=hours)
        
        if not forecast or not forecast.get('predictions'):
            logger.warning(f"No forecast generated for {area_name}")
            return jsonify({
                'area_name': area_name,
                'forecast_generated': datetime.now().isoformat(),
                'forecast_hours': hours,
                'predictions': []
            })
            
        logger.info(f"Successfully generated {len(forecast['predictions'])} predictions for {area_name}")
        return jsonify(forecast)
            
    except Exception as e:
        logger.error(f"Error in forecast endpoint for {area_name}: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({
            'error': f'Server error: {str(e)}',
            'area_name': area_name,
            'predictions': []
        }), 500

@app.route('/api/disaster_alerts', methods=['GET'])
def get_disaster_alerts():
    """Get current disaster alerts for Bengaluru"""
    try:
        count = request.args.get('count', 10, type=int)
        refresh = request.args.get('refresh', False, type=bool)
        
        if refresh:
            # Trigger an immediate update if requested
            disaster_alert_service.update_alerts()
            
        alerts = disaster_alert_service.get_alerts(count=count)
        return jsonify(alerts)
    except Exception as e:
        logger.error(f"Error getting disaster alerts: {e}")
        return jsonify({'error': 'Failed to retrieve disaster alerts'}), 500

# Save current data to historical record every hour for model training
@app.route('/api/historical/save', methods=['POST'])
def save_historical_data():
    """Save current city data to historical records"""
    try:
        success = forecast_service.save_current_data()
        if success:
            return jsonify({'status': 'success', 'message': 'Data saved successfully'})
        else:
            return jsonify({'status': 'error', 'message': 'Failed to save data'}), 500
    except Exception as e:
        logger.error(f"Error saving historical data: {e}")
        return jsonify({'error': str(e)}), 500

# Set up scheduled task to save historical data every hour
if __name__ == '__main__':
    # Create a background thread for data saving
    import threading
    import time
    
    def save_data_periodically():
        while True:
            time.sleep(3600)  # Every hour
            try:
                forecast_service.save_current_data()
                logger.info("Saved historical data automatically")
            except Exception as e:
                logger.error(f"Auto-save failed: {e}")
    
    data_thread = threading.Thread(target=save_data_periodically, daemon=True)
    data_thread.start()
    
    # Run the Flask app
    app.run(host='0.0.0.0', port=5000, debug=True)
