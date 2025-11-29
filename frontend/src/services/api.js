const API_BASE_URL = 'http://127.0.0.1:5000/api';

export const fetchCityData = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/city_data`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching city data:', error);
    throw error;
  }
};

export const runTrafficSimulation = async (duration, intensity) => {
  try {
    const response = await fetch(`${API_BASE_URL}/run_traffic_simulation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        duration: duration,
        intensity: intensity
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error running traffic simulation:', error);
    throw error;
  }
};

export const runPollutionSimulation = async (duration, emissionFactor) => {
  try {
    const response = await fetch(`${API_BASE_URL}/run_pollution_simulation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        duration: duration,
        emission_factor: emissionFactor
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error running pollution simulation:', error);
    throw error;
  }
};

export const updateTrafficData = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/run_traffic_simulation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        duration: 0,  // 0 duration means just get current data
        intensity: 1  // 1 intensity means no modification
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error updating traffic data:', error);
    throw error;
  }
};

export const updatePollutionData = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/run_pollution_simulation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        duration: 0,  // 0 duration means just get current data
        emission_factor: 1  // 1 factor means no modification
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error updating pollution data:', error);
    throw error;
  }
};

export const fetchRealTimeData = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/real_time_data`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching real-time data:', error);
    throw error;
  }
};

export const fetchWeatherData = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/weather_data`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching weather data:', error);
    throw error;
  }
};

export const getConfig = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/config`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error fetching config:', error);
    
    // Return fallback config if we can't reach the API
    return {
      tomtom_api_key: "GdzAXnB8YbZej5BJhqbCH65HEmCMtgxp"
    };
  }
};

export const sendChatMessage = async (query) => {
  try {
    const response = await fetch(`${API_BASE_URL}/chatbot`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error sending chat message:', error);
    throw error;
  }
};

export const getCityForecast = async (hours = 24, topAreas = 5) => {
  try {
    const response = await fetch(`${API_BASE_URL}/forecast/city?hours=${hours}&top_areas=${topAreas}`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching city forecast:', error);
    throw error;
  }
};

export const getAreaForecast = async (areaName, hours = 24) => {
  try {
    const response = await fetch(`${API_BASE_URL}/forecast/area/${encodeURIComponent(areaName)}?hours=${hours}`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error(`Error fetching forecast for area ${areaName}:`, error);
    throw error;
  }
};

export const fetchNewsHighlights = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/news_highlights`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching news highlights:', error);
    throw error;
  }
};

export const fetchAreaAnalysis = async (areaData) => {
  try {
    const response = await fetch(`${API_BASE_URL}/area_analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(areaData),
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching area analysis:', error);
    throw error;
  }
};

export const fetchDisasterAlerts = async (refresh = false) => {
  try {
    const response = await fetch(`${API_BASE_URL}/disaster_alerts?refresh=${refresh}`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching disaster alerts:', error);
    throw error;
  }
};

export const fetchRoute = async (start, end, apiKey) => {
  try {
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${start.lat},${start.lon}:${end.lat},${end.lon}/json?key=${apiKey}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching route:', error);
    throw error;
  }
};
