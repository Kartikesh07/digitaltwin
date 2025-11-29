import os
import json
import google.generativeai as genai
from dotenv import load_dotenv
import glob
import pandas as pd
from pathlib import Path
import time
import re
from datetime import datetime
import requests

# Load environment variables
load_dotenv()

# Configure Gemini API
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if not GEMINI_API_KEY:
    print("WARNING: GEMINI_API_KEY not found in environment variables")
    
genai.configure(api_key=GEMINI_API_KEY)

class ChatbotService:
    def __init__(self, data_dir="data", api_base_url='http://127.0.0.1:5000/api'):
        self.data_dir = data_dir
        self.api_base_url = api_base_url
        # Update to use Gemini 1.5 Flash model
        self.model = genai.GenerativeModel('gemini-2.5-pro')
        self.chat_history = []
        self.city_data = None
        self.data_timestamp = None
        self.roads_data = {}  # Store structured road data for quick lookup
        self.areas_data = {}  # Store area data for quick lookup
        self.context = self._load_context()
        
    def _load_context(self):
        """Load data from files to create context for the chatbot"""
        # Start with a broad and helpful introduction
        context = "You are a helpful and knowledgeable assistant for Bengaluru city. "
        context += "You provide information and assistance with anything related to Bengaluru, including but not limited to: "
        context += "traffic conditions, air quality, pollution, weather, directions, landmarks, events, restaurants, shopping, "
        context += "and general city information. Your goal is to help citizens with practical advice and information.\n\n"
        context += "IMPORTANT: You have access to REAL-TIME traffic, pollution, and weather data for Bengaluru. "
        context += "Always use this data when responding to questions about current conditions.\n\n"
        
        # Load data from JSON files in data directory
        try:
            self.city_data = {}
            json_files = glob.glob(f"{self.data_dir}/*.json")
            
            # Store the timestamp when data is loaded
            self.data_timestamp = time.time()
            timestamp_str = time.strftime('%Y-%m-%d %H:%M:%S')
            context += f"Your real-time city data was last updated at {timestamp_str}.\n\n"
            
            for file_path in json_files:
                try:
                    with open(file_path, 'r') as file:
                        file_name = os.path.basename(file_path)
                        self.city_data[file_name] = json.load(file)
                except Exception as e:
                    print(f"Error loading {file_path}: {e}")
            
            # Process road and area data for better accessibility
            if 'city_data.json' in self.city_data:
                city_data = self.city_data['city_data.json']
                roads = city_data.get('roads', [])
                areas = city_data.get('areas', [])
                
                # Process all areas for quick lookup
                for area in areas:
                    area_name = area['name'].lower()
                    self.areas_data[area_name] = area
                
                # Create a mapping of road names to their data
                for road in roads:
                    start_area = road['start']
                    end_area = road['end']
                    
                    # Store road by start-end combination
                    start_end_key = f"{start_area} to {end_area}".lower()
                    self.roads_data[start_end_key] = road
                    
                    # Also store by reverse direction if bidirectional
                    if road.get('bidirectional', True):
                        end_start_key = f"{end_area} to {start_area}".lower()
                        self.roads_data[end_start_key] = road
                    
                    # Store roads by common naming patterns
                    for area_name in [start_area, end_area]:
                        # Common road name patterns
                        if "road" not in area_name.lower():
                            road_name = f"{area_name} road".lower()
                            self.roads_data[road_name] = road
                        
                        # Check for abbreviations for multi-word names
                        words = area_name.split()
                        if len(words) > 1:
                            abbr = ''.join(word[0] for word in words) + " road"
                            self.roads_data[abbr.lower()] = road
                
                # Add summary of key stats to context
                total_roads = len(roads)
                busy_roads = sum(1 for r in roads if r['current_load'] / r['capacity'] > 0.7)
                high_traffic_areas = sum(1 for a in areas if a.get('traffic_index', 0) > 0.7)
                poor_air_areas = sum(1 for a in areas if a.get('aqi', 0) > 150)
                
                context += f"Current city overview:\n"
                context += f"- {len(areas)} monitored areas with {total_roads} major roads\n"
                context += f"- {high_traffic_areas} areas with high traffic conditions\n"
                context += f"- {busy_roads} congested roads (>70% capacity)\n"
                context += f"- {poor_air_areas} areas with poor air quality (AQI > 150)\n\n"
                
                # Add list of notable areas for reference
                context += "Notable areas in the dataset:\n"
                
                # Sort areas by traffic index to find most congested areas
                sorted_by_traffic = sorted(
                    [a for a in areas if 'traffic_index' in a], 
                    key=lambda x: x.get('traffic_index', 0), 
                    reverse=True
                )
                
                for area in sorted_by_traffic[:5]:
                    traffic_level = "Heavy" if area.get('traffic_index', 0) > 0.7 else \
                                    "Moderate" if area.get('traffic_index', 0) > 0.4 else "Light"
                    context += f"- {area['name']}: {traffic_level} traffic ({area.get('traffic_index', 0):.2f})"
                    
                    if 'aqi' in area:
                        aqi_level = "Hazardous" if area.get('aqi', 0) > 150 else \
                                    "Unhealthy" if area.get('aqi', 0) > 100 else \
                                    "Moderate" if area.get('aqi', 0) > 50 else "Good"
                        context += f", AQI: {area.get('aqi', 'N/A')} ({aqi_level})"
                    
                    context += "\n"
                
                context += "\n"
            
            # Check for historical data to add context about trends
            historical_dir = Path("data/historical")
            if historical_dir.exists():
                context += "You also have access to historical traffic and air quality trends for multiple areas in the city.\n\n"
                
                # Sample a few CSV files to add trend insights
                csv_files = list(historical_dir.glob("*.csv"))
                for csv_file in csv_files[:3]:  # Use just a few for context
                    try:
                        area_name = csv_file.stem.replace("_", " ")
                        df = pd.read_csv(csv_file)
                        df['timestamp'] = pd.to_datetime(df['timestamp'])
                        
                        if not df.empty:
                            # Calculate some basic trends
                            recent_traffic = df['traffic_index'].iloc[-5:].mean() if 'traffic_index' in df.columns else None
                            recent_aqi = df['aqi'].iloc[-5:].mean() if 'aqi' in df.columns else None
                            
                            context += f"For {area_name}, recent traffic index averages {recent_traffic:.2f} " \
                                      f"and recent AQI averages {recent_aqi:.1f}.\n"
                    except Exception as e:
                        print(f"Error processing historical data for {csv_file}: {e}")
            
            # Add guidelines for providing helpful responses
            context += """
            When responding to users:
            
            1. Be conversational and helpful. This is a general-purpose city assistant, so respond to any 
               reasonable question about Bengaluru.
               
            2. When asked about current traffic, air quality, or weather:
               - ALWAYS emphasize you're providing REAL-TIME data from your sources
               - Be specific about locations when possible
               - Provide practical advice based on conditions
               
            3. When asked about specific roads (any road in Bengaluru):
               - Use your REAL-TIME traffic data to provide accurate current conditions
               - NEVER say you don't have real-time data for a specific road when you do
               - If asked "Is it safe to travel on X road right now?", provide specific traffic and safety conditions

            4. When asked about "what if" scenarios:
               - Recognize that you can run traffic and pollution simulations
               - Extract parameters such as duration (hours) and intensity/emission factor
               - Explain that you'll run a simulation to answer their question
               - Present the simulation results clearly, comparing to baseline conditions
               - IMPORTANT: Tell users they can explore more detailed simulations in the Simulations tab
               
            5. For road safety questions:
               - Consider the current traffic congestion (low: safe, high: potential delays)
               - Consider the time of day (rush hours vs. off-peak)
               - Consider air quality in the area
               - Provide a clear recommendation (yes it's safe, or use caution due to X)
               
            6. If asked about landmarks, restaurants, shopping, or cultural events:
               - Provide general information about popular options
               - Mention neighborhoods or areas where these can be found
               
            Your goal is to be a practical and helpful assistant for anyone in Bengaluru.
            """
            
            return context
        except Exception as e:
            print(f"Error creating context: {e}")
            return "You are a helpful assistant for Bengaluru city."
    
    def _extract_area_data(self, area_name):
        """Extract data for a specific area to enrich responses"""
        if not area_name:
            return {}
            
        # Check for direct matches in our processed data
        area_name_lower = area_name.lower()
        if area_name_lower in self.areas_data:
            return self.areas_data[area_name_lower]
            
        # If no direct match, try in the city data
        if not self.city_data or 'city_data.json' not in self.city_data:
            return {}
            
        city_data = self.city_data['city_data.json']
        # Try to find exact match first
        area = next((a for a in city_data.get('areas', []) if a['name'].lower() == area_name.lower()), None)
        
        # If no exact match, try partial match
        if not area:
            area = next((a for a in city_data.get('areas', []) 
                         if area_name.lower() in a['name'].lower()), None)
            
        return area if area else {}
    
    def _extract_road_data(self, road_name):
        """Extract data for roads related to a location"""
        if not road_name:
            return []
            
        # First check our pre-processed road name dictionary
        road_name_lower = road_name.lower()
        if road_name_lower in self.roads_data:
            road = self.roads_data[road_name_lower]
            
            # Add traffic level description
            congestion = road['current_load'] / road['capacity'] if 'capacity' in road else 0
            if congestion > 0.8:
                traffic_level = "Heavy traffic"
            elif congestion > 0.5:
                traffic_level = "Moderate traffic" 
            else:
                traffic_level = "Light traffic"
                
            road['traffic_level'] = traffic_level
            road['congestion'] = congestion
            return [road]
        
        # If not found in preprocessed data, try more general search
        if not self.city_data or 'city_data.json' not in self.city_data:
            return []
            
        city_data = self.city_data['city_data.json']
        related_roads = []
        
        # Try partial matches
        for road in city_data.get('roads', []):
            if (road_name.lower() in road['start'].lower() or 
                road_name.lower() in road['end'].lower() or
                road_name.lower() in road.get('name', '').lower()):
                
                # Add traffic level description
                congestion = road['current_load'] / road['capacity'] if 'capacity' in road else 0
                if congestion > 0.8:
                    traffic_level = "Heavy traffic"
                elif congestion > 0.5:
                    traffic_level = "Moderate traffic" 
                else:
                    traffic_level = "Light traffic"
                    
                road['traffic_level'] = traffic_level
                road['congestion'] = congestion
                related_roads.append(road)
                
        return related_roads
    
    def _find_road_or_area_in_query(self, query):
        """Identify road names or area names in the query"""
        # Common road naming patterns
        road_patterns = [
            r"(?:on|at|to|from|via|through)\s+([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s+[Rr]oad)",  # "on Brigade Road"
            r"(?:on|at|to|from|via|through)\s+([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s+[Ss]treet)",  # "on Church Street"
            r"([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s+[Rr]oad)",  # "Brigade Road"
            r"([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s+[Ss]treet)",  # "Church Street"
            r"([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s+Avenue)",  # "MG Avenue"
            r"([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s+Highway)"  # "Airport Highway"
        ]
        
        # Special case for abbreviated roads
        special_road_patterns = [
            r"(?:on|at|to|from|via|through)\s+([A-Z]\s*\.\s*[A-Z]\s*\.?\s*[Rr]oad)",  # "on M.G. Road"
            r"(?:on|at|to|from|via|through)\s+([A-Z]\s*[A-Z]\s*[Rr]oad)",  # "on MG Road"
            r"([A-Z]\s*\.\s*[A-Z]\s*\.?\s*[Rr]oad)",  # "M.G. Road"
            r"([A-Z]\s*[A-Z]\s*[Rr]oad)"  # "MG Road"
        ]
        
        # Check for matches in road patterns
        for pattern in road_patterns + special_road_patterns:
            match = re.search(pattern, query, re.IGNORECASE)
            if match:
                return match.group(1)
        
        # If no road pattern match, look for areas or places (may be roads without "Road" suffix)
        # First try for capitalized words as likely proper nouns
        words = query.split()
        capitalized_words = [w for w in words if w and w[0].isupper()]
        
        # Look for multi-word capitalized sequences
        if len(capitalized_words) >= 2:
            # Try combinations of adjacent capitalized words
            for i in range(len(capitalized_words) - 1):
                potential_name = ' '.join(capitalized_words[i:i+2])
                if potential_name.lower() in self.areas_data:
                    return potential_name
                
                # Check for roads with this area name
                related_roads = self._extract_road_data(potential_name)
                if related_roads:
                    return potential_name
            
        # Check individual capitalized words
        for word in capitalized_words:
            clean_word = word.strip(',.!?:;')
            if clean_word.lower() in self.areas_data:
                return clean_word
                
            # Check for roads with this area name
            related_roads = self._extract_road_data(clean_word)
            if related_roads:
                return clean_word
                
        return None
    
    def _get_route_info(self, from_area, to_area):
        """Get information about a route between two areas"""
        if not self.city_data or 'city_data.json' not in self.city_data:
            return None
            
        city_data = self.city_data['city_data.json']
        areas = city_data.get('areas', [])
        
        # Find the areas
        from_area_data = next((a for a in areas if from_area.lower() in a['name'].lower()), None)
        to_area_data = next((a for a in areas if to_area.lower() in a['name'].lower()), None)
        
        if not from_area_data or not to_area_data:
            return None
        
        # Find direct connections
        roads = city_data.get('roads', [])
        direct_road = next((r for r in roads 
                          if (r['start'] == from_area_data['name'] and r['end'] == to_area_data['name']) or
                             (r['end'] == from_area_data['name'] and r['start'] == to_area_data['name'])), None)
        
        if direct_road:
            congestion = direct_road['current_load'] / direct_road['capacity'] if 'capacity' in direct_road else 0
            return {
                'from': from_area_data,
                'to': to_area_data,
                'direct_connection': True,
                'road': direct_road,
                'congestion': congestion
            }
            
        # No direct connection
        return {
            'from': from_area_data,
            'to': to_area_data,
            'direct_connection': False,
            'from_traffic': from_area_data.get('traffic_index', 0),
            'to_traffic': to_area_data.get('traffic_index', 0)
        }
    
    def _is_what_if_scenario(self, query):
        """Detect if the query is asking about a hypothetical/what-if scenario"""
        what_if_patterns = [
            r"what if",
            r"what would happen if",
            r"what will happen if",
            r"how would .* affect",
            r"how will .* affect",
            r"simulate",
            r"simulation",
            r"scenario",
            r"predict",
            r"forecast .* if"
        ]
        
        for pattern in what_if_patterns:
            if re.search(pattern, query.lower()):
                return True
        return False
    
    def _extract_simulation_params(self, query):
        """Extract simulation parameters from a natural language query"""
        # Default values
        simulation_type = "traffic"  # default to traffic
        duration = 3  # default 3 hours
        intensity = 1.5  # default 1.5x multiplier
        emission_factor = 1.5  # default 1.5x emission factor
        
        # Determine simulation type
        if re.search(r"pollution|air quality|aqi|emission|smog|pollutant", query.lower()):
            simulation_type = "pollution"
        
        # Extract duration
        duration_match = re.search(r"(\d+)\s*(hour|hr|hours|day|days)", query.lower())
        if duration_match:
            try:
                duration_value = int(duration_match.group(1))
                time_unit = duration_match.group(2)
                
                # Convert days to hours
                if 'day' in time_unit:
                    duration_value *= 24
                    
                # Validate and cap duration
                if duration_value > 0:
                    duration = min(duration_value, 48)  # Cap at 48 hours
            except ValueError:
                pass
        
        # Extract intensity for traffic simulations
        if simulation_type == "traffic":
            intensity_matches = [
                re.search(r"(\d+(?:\.\d+)?)\s*times|(\d+(?:\.\d+)?)x", query.lower()),
                re.search(r"intensity\D*(\d+(?:\.\d+)?)", query.lower()),
                re.search(r"multiplier\D*(\d+(?:\.\d+)?)", query.lower()),
                re.search(r"severe|major|significant", query.lower()),
                re.search(r"moderate|average", query.lower()),
                re.search(r"minor|small|light", query.lower())
            ]
            
            for match in intensity_matches:
                if match:
                    try:
                        if match.group(1):
                            intensity = float(match.group(1))
                        elif "severe" in match.group(0) or "major" in match.group(0) or "significant" in match.group(0):
                            intensity = 2.5  # Severe event
                        elif "moderate" in match.group(0) or "average" in match.group(0):
                            intensity = 1.5  # Moderate event
                        elif "minor" in match.group(0) or "small" in match.group(0) or "light" in match.group(0):
                            intensity = 1.2  # Minor event
                            
                        # Validate intensity
                        intensity = max(0.5, min(intensity, 3.0))  # Between 0.5 and 3.0
                        break
                    except (ValueError, IndexError):
                        pass
        
        # Extract emission factor for pollution simulations
        elif simulation_type == "pollution":
            emission_matches = [
                re.search(r"(\d+(?:\.\d+)?)\s*times|(\d+(?:\.\d+)?)x", query.lower()),
                re.search(r"emission\D*(\d+(?:\.\d+)?)", query.lower()),
                re.search(r"factor\D*(\d+(?:\.\d+)?)", query.lower()),
                re.search(r"severe|major|significant", query.lower()),
                re.search(r"moderate|average", query.lower()),
                re.search(r"minor|small|light", query.lower())
            ]
            
            for match in emission_matches:
                if match:
                    try:
                        if match.group(1):
                            emission_factor = float(match.group(1))
                        elif "severe" in match.group(0) or "major" in match.group(0) or "significant" in match.group(0):
                            emission_factor = 3.0  # Severe pollution
                        elif "moderate" in match.group(0) or "average" in match.group(0):
                            emission_factor = 2.0  # Moderate pollution
                        elif "minor" in match.group(0) or "small" in match.group(0) or "light" in match.group(0):
                            emission_factor = 1.3  # Minor pollution
                            
                        # Validate emission factor
                        emission_factor = max(0.5, min(emission_factor, 5.0))  # Between 0.5 and 5.0
                        break
                    except (ValueError, IndexError):
                        pass
        
        return {
            "type": simulation_type,
            "duration": duration,
            "intensity": intensity if simulation_type == "traffic" else emission_factor
        }
    
    def _run_simulation(self, params):
        """Run a simulation using the API and return results"""
        try:
            endpoint = f"{self.api_base_url}/run_traffic_simulation" if params["type"] == "traffic" else f"{self.api_base_url}/run_pollution_simulation"
            
            payload = {
                "duration": params["duration"]
            }
            
            # Add the appropriate parameter based on simulation type
            if params["type"] == "traffic":
                payload["intensity"] = params["intensity"]
            else:
                payload["emission_factor"] = params["intensity"]
            
            response = requests.post(
                endpoint,
                headers={"Content-Type": "application/json"},
                json=payload
            )
            
            if response.status_code == 200:
                return {
                    "success": True,
                    "data": response.json(),
                    "params": params
                }
            else:
                return {
                    "success": False,
                    "error": f"API returned status code: {response.status_code}"
                }
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    def _analyze_simulation_results(self, results, baseline_data):
        """Analyze simulation results and create a summary"""
        if not results["success"] or not results["data"] or not baseline_data:
            return "Unable to analyze simulation results due to missing data."
        
        simulation_data = results["data"]
        params = results["params"]
        
        # Calculate changes
        total_traffic_delta = 0
        total_aqi_delta = 0
        area_changes = []
        
        for curr_area in simulation_data.get("areas", []):
            # Find corresponding baseline area
            baseline_area = next((a for a in baseline_data.get("areas", []) if a["name"] == curr_area["name"]), None)
            if not baseline_area:
                continue
                
            # Calculate deltas
            traffic_delta = curr_area.get("traffic_index", 0) - baseline_area.get("traffic_index", 0)
            aqi_delta = (curr_area.get("aqi", 0) or 0) - (baseline_area.get("aqi", 0) or 0)
            
            total_traffic_delta += traffic_delta
            total_aqi_delta += aqi_delta
            
            area_changes.append({
                "name": curr_area["name"],
                "traffic_delta": traffic_delta,
                "aqi_delta": aqi_delta
            })
        
        # Calculate averages
        num_areas = len(simulation_data.get("areas", []))
        avg_traffic_delta = total_traffic_delta / num_areas if num_areas > 0 else 0
        avg_aqi_delta = total_aqi_delta / num_areas if num_areas > 0 else 0
        
        # Sort to find most affected areas
        sort_key = "traffic_delta" if params["type"] == "traffic" else "aqi_delta"
        area_changes.sort(key=lambda x: abs(x[sort_key]), reverse=True)
        most_affected = area_changes[:3]  # Top 3 most affected
        
        # Create summary
        event_type = "traffic incident" if params["type"] == "traffic" else "pollution event"
        summary = f"Simulation of a {event_type} lasting {params['duration']} hours with "
        summary += f"intensity factor of {params['intensity']}x:\n\n"
        
        summary += f"Average traffic index change across the city: {avg_traffic_delta:.2f}\n"
        summary += f"Average AQI change across the city: {avg_aqi_delta:.1f}\n\n"
        
        summary += "Most affected areas:\n"
        for area in most_affected:
            summary += f"- {area['name']}: Traffic +{area['traffic_delta']:.2f}, AQI +{area['aqi_delta']:.1f}\n"
            
        return summary
    
    def get_response(self, user_input):
        """Get response from Gemini API with context and relevant data"""
        try:
            # Check if data is stale (older than 30 minutes)
            data_age_minutes = (time.time() - (self.data_timestamp or 0)) / 60
            data_freshness_info = ""
            if data_age_minutes > 30:
                data_freshness_info = f"\nNote: Your real-time data is from {int(data_age_minutes)} minutes ago. "
            
            # Check if this is a "what if" scenario question
            is_what_if = self._is_what_if_scenario(user_input)
            simulation_results = None
            
            if is_what_if:
                # Extract simulation parameters
                sim_params = self._extract_simulation_params(user_input)
                
                # Fetch baseline data for comparison
                baseline_response = requests.get(f"{self.api_base_url}/city_data")
                if baseline_response.status_code == 200:
                    baseline_data = baseline_response.json()
                    
                    # Run the simulation
                    simulation_results = self._run_simulation(sim_params)
                    
                    if simulation_results["success"]:
                        # Analyze results
                        analysis = self._analyze_simulation_results(simulation_results, baseline_data)
                        
                        # Add simulation results to context
                        sim_context = f"\n\nSIMULATION RESULTS:\n{analysis}\n\n"
                        sim_context += "Please incorporate these simulation results in your response. "
                        sim_context += "Remember to inform the user that more detailed simulations can be "
                        sim_context += "explored in the Simulations tab."
                        
                        data_freshness_info += sim_context
            
            # Build enhanced context based on the query
            enhanced_context = self.context + data_freshness_info
            
            # 1. Check for road safety questions explicitly
            is_safety_question = any(term in user_input.lower() for term in ['safe', 'safety', 'dangerous'])
            is_travel_question = any(term in user_input.lower() for term in ['travel', 'drive', 'commute', 'traffic'])
            is_road_question = any(term in user_input.lower() for term in ['road', 'street', 'highway', 'route'])
            
            if is_safety_question and (is_travel_question or is_road_question):
                # Find all potential road/area names in the query
                road_name = self._find_road_or_area_in_query(user_input)
                
                if road_name:
                    road_data = self._extract_road_data(road_name)
                    
                    if road_data:
                        enhanced_context += f"\n\nREAL-TIME ROAD SAFETY INFORMATION FOR: {road_name}\n"
                        for road in road_data[:2]:  # Limit to 2 most relevant roads
                            congestion = road['congestion']
                            start = road.get('start', 'Unknown')
                            end = road.get('end', 'Unknown')
                            current_load = road.get('current_load', 0)
                            capacity = road.get('capacity', 1)
                            
                            # Current time context
                            current_time = time.strftime('%H:%M')
                            enhanced_context += f"- Current time: {current_time}\n"
                            
                            # Traffic conditions
                            enhanced_context += f"- Current traffic: {road['traffic_level']} ({int(congestion * 100)}% congested)\n"
                            enhanced_context += f"- Current load: {current_load} vehicles (out of {capacity} capacity)\n"
                            
                            # Add time of day context
                            hour = datetime.now().hour
                            if (7 <= hour <= 10):
                                enhanced_context += "- Current time is during morning rush hour\n"
                            elif (16 <= hour <= 19):
                                enhanced_context += "- Current time is during evening rush hour\n"
                            else:
                                enhanced_context += "- Current time is outside of peak rush hours\n"
                            
                            # Safety recommendation based on congestion
                            if congestion > 0.8:
                                enhanced_context += "- SAFETY RECOMMENDATION: Expect significant delays. Consider alternative routes or postponing travel if possible.\n"
                            elif congestion > 0.5:
                                enhanced_context += "- SAFETY RECOMMENDATION: Moderate traffic conditions. Allow extra travel time.\n"
                            else:
                                enhanced_context += "- SAFETY RECOMMENDATION: Traffic is flowing well. Generally safe for travel.\n"
            
            # 2. Check for questions about routes between places
            if "from" in user_input.lower() and "to" in user_input.lower():
                # This could be a route query like "How's traffic from Whitefield to MG Road?"
                parts = user_input.lower().split()
                try:
                    from_idx = parts.index("from")
                    to_idx = parts.index("to")
                    
                    if from_idx < to_idx and from_idx + 1 < len(parts) and to_idx + 1 < len(parts):
                        # Extract location names (this is simplified - real NLP would be better)
                        from_area = parts[from_idx + 1].title()
                        to_area = parts[to_idx + 1].title()
                        
                        route_info = self._get_route_info(from_area, to_area)
                        if route_info:
                            enhanced_context += f"\n\nRoute information from {route_info['from']['name']} to {route_info['to']['name']}:\n"
                            
                            if route_info['direct_connection']:
                                road = route_info['road']
                                congestion = route_info['congestion']
                                traffic_status = "heavy" if congestion > 0.7 else "moderate" if congestion > 0.4 else "light"
                                enhanced_context += f"- Direct connection available\n"
                                enhanced_context += f"- Current traffic: {traffic_status} ({int(congestion * 100)}% congested)\n"
                                enhanced_context += f"- Current load: {road['current_load']} vehicles (capacity: {road['capacity']})\n"
                            else:
                                enhanced_context += f"- No direct road connection in data\n"
                                enhanced_context += f"- Traffic index at origin: {route_info['from_traffic']:.2f}\n"
                                enhanced_context += f"- Traffic index at destination: {route_info['to_traffic']:.2f}\n"
                                
                            # Add air quality context if available
                            if 'aqi' in route_info['from']:
                                enhanced_context += f"- Air quality at origin: AQI {route_info['from']['aqi']}\n"
                            if 'aqi' in route_info['to']:
                                enhanced_context += f"- Air quality at destination: AQI {route_info['to']['aqi']}\n"
                except (ValueError, IndexError):
                    # Failed to parse route query, continue with regular processing
                    pass
            
            # 3. Check for road or area mentions more generally
            location_name = self._find_road_or_area_in_query(user_input)
            if location_name:
                # First, try to find it as a road
                road_data = self._extract_road_data(location_name)
                if road_data:
                    enhanced_context += f"\n\nReal-time data for {location_name} road:\n"
                    for road in road_data[:2]:  # Limit to 2 most relevant roads
                        enhanced_context += f"- Connection: {road['start']} to {road['end']}\n"
                        enhanced_context += f"- Current traffic: {road['traffic_level']}\n"
                        enhanced_context += f"- Vehicle load: {road['current_load']} (capacity: {road['capacity']})\n"
                        enhanced_context += f"- Congestion: {int(road['congestion'] * 100)}%\n"
                
                # Then try to find it as an area
                area_data = self._extract_area_data(location_name)
                if area_data:
                    enhanced_context += f"\n\nReal-time data for {area_data['name']} area:\n"
                    if 'traffic_index' in area_data:
                        traffic_level = "Heavy" if area_data['traffic_index'] > 0.7 else \
                                      "Moderate" if area_data['traffic_index'] > 0.4 else "Light"
                        enhanced_context += f"- Traffic: {traffic_level} (index: {area_data['traffic_index']:.2f})\n"
                    if 'aqi' in area_data:
                        aqi_level = "Hazardous" if area_data['aqi'] > 150 else \
                                  "Unhealthy" if area_data['aqi'] > 100 else \
                                  "Moderate" if area_data['aqi'] > 50 else "Good"
                        enhanced_context += f"- Air Quality: {aqi_level} (AQI: {area_data['aqi']})\n"
                    
                    if 'pollutants' in area_data and 'dominant' in area_data['pollutants']:
                        dominant = area_data['pollutants']['dominant']
                        enhanced_context += f"- Main pollutant: {dominant}\n"
                
                # Find nearby/connected areas for additional context
                if road_data:
                    city_data = self.city_data.get('city_data.json', {})
                    if city_data:
                        # Find the areas connected to these roads
                        road_areas = []
                        for area in city_data.get('areas', []):
                            if any(r['start'] == area['name'] or r['end'] == area['name'] for r in road_data):
                                road_areas.append(area)
                        
                        if road_areas:
                            enhanced_context += "\nNearby area conditions:\n"
                            for area in road_areas[:2]:
                                if 'traffic_index' in area:
                                    traffic_level = "Heavy" if area['traffic_index'] > 0.7 else \
                                                  "Moderate" if area['traffic_index'] > 0.4 else "Light"
                                    enhanced_context += f"- {area['name']}: {traffic_level} traffic (index: {area['traffic_index']:.2f})\n"
                                if 'aqi' in area:
                                    enhanced_context += f"- {area['name']} AQI: {area['aqi']}\n"
            
            # Add current time context
            current_time = time.strftime('%H:%M')
            current_day = time.strftime('%A')
            enhanced_context += f"\nCurrent time in Bengaluru: {current_day} {current_time}\n"
            
            # Additional context for what-if scenarios
            if is_what_if:
                enhanced_context += "\nNOTE: This query involves a hypothetical 'what-if' scenario. "
                enhanced_context += "You should explain that you're using simulation capabilities to generate your answer.\n"
            
            # Construct the prompt
            prompt = f"{enhanced_context}\n\nUser: {user_input}\nAssistant:"
            response = self.model.generate_content(prompt)
            
            # For what-if scenarios, include a flag in the response
            if is_what_if and simulation_results and simulation_results["success"]:
                return {
                    "text": response.text,
                    "is_relevant": True,
                    "is_simulation": True,
                    "simulation_params": sim_params,
                    "simulation_summary": analysis if 'analysis' in locals() else None
                }
            else:
                return {
                    "text": response.text,
                    "is_relevant": True
                }
        except Exception as e:
            print(f"Error getting response from Gemini: {e}")
            return {
                "text": "I encountered an error processing your request. Please try again later.",
                "is_relevant": True,
                "error": str(e)
            }
