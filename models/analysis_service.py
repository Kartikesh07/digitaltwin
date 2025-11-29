import os
import google.generativeai as genai
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configure Gemini API
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if not GEMINI_API_KEY:
    print("WARNING: GEMINI_API_KEY not found in environment variables for AnalysisService")
else:
    genai.configure(api_key=GEMINI_API_KEY)

class AnalysisService:
    def __init__(self):
        # Using Gemini 1.5 Flash for speed and cost-effectiveness
        self.model = genai.GenerativeModel('gemini-2.5-pro')

    def get_area_analysis(self, area_data):
        """
        Generates a concise analysis of an area's condition using the Gemini API.
        """
        if not GEMINI_API_KEY:
            return "AI analysis is unavailable: GEMINI_API_KEY is not configured."

        try:
            prompt = self._build_prompt(area_data)
            response = self.model.generate_content(prompt)
            return response.text
        except Exception as e:
            print(f"Error generating analysis with Gemini: {e}")
            return "An error occurred while generating the AI analysis."

    def _build_prompt(self, area):
        """
        Constructs a detailed prompt for the Gemini API based on area data.
        """
        prompt = f"""
        You are an expert urban analyst for Bengaluru, India. Your task is to provide a concise, insightful analysis for citizens about the current conditions in a specific area.

        **Area Data:**
        - Name: {area.get('name', 'N/A')}
        - Population: {area.get('population', 'N/A')}
        - Traffic Index: {area.get('traffic_index', 'N/A')} (A value from 0 to 1, where > 0.7 is high traffic)
        - Air Quality Index (AQI): {area.get('aqi', 'N/A')} (Higher is worse. >100 is unhealthy)
        - Dominant Pollutant: {area.get('pollutants', {}).get('dominant', 'N/A')}
        - Weather: {area.get('weather', {}).get('description', 'N/A')}
        - Temperature: {area.get('weather', {}).get('temp', 'N/A')}°C
        - Wind Speed: {area.get('weather', {}).get('wind_speed', 'N/A')} m/s

        **Instructions:**
        Based on the data above, provide a brief analysis in two parts: "Key Insights" and "Citizen Actions".
        1.  **Key Insights:** In 2-3 bullet points, explain the likely reasons for the current traffic and air quality. Connect the data points. For example, link high traffic to high AQI, or mention how weather (like low wind) could be affecting pollution.
        2.  **Citizen Actions:** In 2-3 bullet points, suggest simple, actionable steps citizens can take. Examples: "Consider using public transport," "Wear a mask if you have respiratory issues," "Avoid outdoor exercise during peak pollution hours."

        **Format:**
        Use Markdown for formatting. Start with `### Key Insights` and `### Citizen Actions`. Be concise and easy to understand for a general audience. Do not repeat the input data.
        """
        return prompt
