import React from 'react';

function Weather({ weatherData }) {
  if (!weatherData) {
    return (
      <div className="p-4 bg-gray-100 rounded-lg text-center">
        <p>Weather data unavailable</p>
      </div>
    );
  }

  const formatTime = (timestamp) => {
    if (!timestamp) return 'N/A';
    if (typeof timestamp === 'string' && timestamp.includes(':')) {
      // Handle time string format from WeatherAPI.com
      return timestamp;
    }
    // Handle unix timestamp from APIs
    const date = new Date(timestamp * 1000);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Weather icon - WeatherAPI provides full URLs
  const iconUrl = weatherData.icon_url;

  // Get appropriate weather background class
  const getWeatherClass = () => {
    const isDay = weatherData.is_day !== false;
    const condition = weatherData.description?.toLowerCase() || '';
    
    // Handle various weather conditions
    if (condition.includes('thunder')) return 'bg-gradient-to-br from-gray-700 to-gray-900';
    if (condition.includes('drizzle')) return 'bg-gradient-to-br from-blue-300 to-blue-400';
    if (condition.includes('rain')) return 'bg-gradient-to-br from-blue-400 to-blue-600';
    if (condition.includes('snow')) return 'bg-gradient-to-br from-blue-50 to-blue-100';
    if (condition.includes('mist') || condition.includes('fog')) return 'bg-gradient-to-br from-gray-300 to-gray-400';
    if (condition.includes('clear') || condition.includes('sunny')) {
      return isDay 
        ? 'bg-gradient-to-br from-blue-400 to-blue-300' 
        : 'bg-gradient-to-br from-blue-900 to-purple-900';
    }
    // Default for clouds or other conditions
    return isDay
      ? 'bg-gradient-to-br from-blue-200 to-gray-200'
      : 'bg-gradient-to-br from-gray-700 to-gray-800';
  };
  
  // Text color based on background
  const getTextColor = () => {
    const condition = weatherData.description?.toLowerCase() || '';
    if (condition.includes('snow')) return 'text-gray-800';
    return 'text-white';
  };

  return (
    <div className={`p-4 rounded-lg shadow-lg ${getWeatherClass()} ${getTextColor()}`}>
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-lg">{weatherData.city_name || 'Bengaluru'}</h3>
          <p className="text-2xl font-bold">{weatherData.temp}°C</p>
          <p>Feels like: {weatherData.feels_like}°C</p>
        </div>
        <div className="text-right">
          {iconUrl && (
            <img 
              src={iconUrl} 
              alt={weatherData.description} 
              className="w-16 h-16 inline-block"
            />
          )}
          <p className="capitalize">{weatherData.description}</p>
        </div>
      </div>
      
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div>
          <span className="block text-xs opacity-80">Humidity</span>
          <span>{weatherData.humidity}%</span>
        </div>
        <div>
          <span className="block text-xs opacity-80">Wind</span>
          <span>{weatherData.wind_speed.toFixed(1)} m/s {weatherData.wind_dir_compass}</span>
        </div>
        {weatherData.precipitation !== undefined && (
          <div>
            <span className="block text-xs opacity-80">Precipitation</span>
            <span>{weatherData.precipitation} mm</span>
          </div>
        )}
        {weatherData.uv_index !== undefined && (
          <div>
            <span className="block text-xs opacity-80">UV Index</span>
            <span>{weatherData.uv_index}</span>
          </div>
        )}
      </div>
      
      {weatherData.timestamp && (
        <div className="mt-3 text-right">
          <span className="text-xs opacity-70">
            Updated: {new Date(weatherData.timestamp).toLocaleTimeString()}
          </span>
        </div>
      )}
    </div>
  );
}

export default Weather;

