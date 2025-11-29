import { useState, useEffect } from 'react';
import { getAreaForecast, getCityForecast } from '../services/api';

function ForecastPanel({ selectedArea, hours = 24 }) {
  const [forecast, setForecast] = useState(null);
  const [weatherForecast, setWeatherForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('traffic'); // 'traffic', 'pollution', or 'weather'

  useEffect(() => {
    const loadForecast = async () => {
      setLoading(true);
      setError(null);
      
      // Create an abort controller for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout
      
      try {
        // Always fetch city-wide forecast instead of area-specific
        try {
          const data = await getCityForecast(hours, 5);
          setForecast(data);
          console.log('City forecast data:', data);
        } catch (fetchErr) {
          console.error('Error fetching city forecast:', fetchErr);
          // Set empty but valid structure
          setForecast({
            city_name: 'Bengaluru',
            area_forecasts: []
          });
        }
        
        // Fetch city-wide weather forecast
        try {
          const weatherResponse = await fetch(
            'http://127.0.0.1:5000/api/forecast/weather/city',
            { signal: controller.signal }
          );
          if (weatherResponse.ok) {
            const weatherData = await weatherResponse.json();
            if (weatherData && weatherData.forecast && weatherData.forecast.length > 0) {
              setWeatherForecast(weatherData);
            }
          }
        } catch (weatherErr) {
          if (weatherErr.name !== 'AbortError') {
            console.log('Weather forecast not available:', weatherErr);
          }
        }
      } catch (err) {
        if (err.name === 'AbortError') {
          console.error('Forecast request timed out');
          setError('Request timed out. Please try again.');
        } else {
          console.error('Error loading forecast:', err);
          setError('Failed to load forecast data');
        }
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    };

    loadForecast();
  }, [selectedArea, hours]);

  if (loading) {
    return (
      <div className="bg-slate-100 p-4 rounded-lg text-center">
        <div className="inline-block animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
        <p className="mt-2 text-sm text-slate-600">Loading forecast...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 p-4 rounded-lg border border-red-200">
        <p className="text-red-700 text-sm">{error}</p>
      </div>
    );
  }

  if (!forecast && !weatherForecast) {
    return (
      <div className="bg-slate-100 p-4 rounded-lg">
        <p className="text-slate-600 text-sm">No forecast data available</p>
      </div>
    );
  }

  const renderTrafficForecast = () => {
    if (!forecast?.area_forecasts || forecast.area_forecasts.length === 0) {
      return (
        <div className="text-center py-8">
          <svg className="w-16 h-16 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <p className="text-slate-600 text-sm">Generating traffic forecast...</p>
          <p className="text-xs text-slate-500 mt-2">AI models are analyzing traffic patterns</p>
        </div>
      );
    }

    // Calculate average traffic across all areas for each time slot
    const timeSlots = forecast.area_forecasts[0]?.predictions || [];
    const avgPredictions = timeSlots.map((_, timeIndex) => {
      const timestamp = timeSlots[timeIndex].timestamp;
      const values = forecast.area_forecasts
        .map(area => area.predictions[timeIndex]?.traffic_index)
        .filter(v => v !== undefined);
      
      const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
      
      return { timestamp, value: avg };
    });

    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-lg border border-blue-200">
          <h3 className="text-base font-bold text-blue-900 flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Traffic Index Forecast - Bengaluru
          </h3>
          <p className="text-sm text-blue-700 mt-1">City-wide average across {forecast.area_forecasts.length} areas</p>
        </div>

        {/* Line Chart */}
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <div className="relative h-80">
            {/* Y-axis */}
            <div className="absolute left-0 top-0 bottom-8 w-16 flex flex-col justify-between text-sm text-slate-600 font-medium">
              <span className="text-red-600">1.0</span>
              <span className="text-amber-600">0.75</span>
              <span className="text-yellow-600">0.5</span>
              <span className="text-green-600">0.25</span>
              <span className="text-green-600">0.0</span>
            </div>
            
            {/* Chart area */}
            <div className="ml-16 mr-4 h-full pb-8 relative">
              {/* Gradient background zones */}
              <div className="absolute inset-0 mb-8">
                <div className="absolute top-0 w-full h-1/4 bg-gradient-to-b from-red-100 to-transparent opacity-40"></div>
                <div className="absolute bottom-0 w-full h-1/4 bg-gradient-to-t from-green-100 to-transparent opacity-40"></div>
              </div>

              {/* Grid lines */}
              <div className="absolute inset-0 mb-8 flex flex-col justify-between">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="border-t border-slate-200"></div>
                ))}
              </div>

              {/* SVG for line and area */}
              <svg className="absolute inset-0 w-full h-full mb-8" preserveAspectRatio="none">
                {/* Area fill with gradient */}
                <defs>
                  <linearGradient id="trafficGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.05" />
                  </linearGradient>
                </defs>
                
                {/* Area under the line */}
                <path
                  d={`M 0,100 ${avgPredictions.slice(0, 24).map((pred, idx) => {
                    const x = (idx / 23) * 100;
                    const y = 100 - (pred.value * 100);
                    return `L ${x},${y}`;
                  }).join(' ')} L 100,100 Z`}
                  fill="url(#trafficGradient)"
                />
                
                {/* Line */}
                <polyline
                  points={avgPredictions.slice(0, 24).map((pred, idx) => {
                    const x = (idx / 23) * 100;
                    const y = 100 - (pred.value * 100);
                    return `${x}%,${y}%`;
                  }).join(' ')}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="drop-shadow-md"
                />
                
                {/* Data points */}
                {avgPredictions.slice(0, 24).map((pred, idx) => {
                  const x = (idx / 23) * 100;
                  const y = 100 - (pred.value * 100);
                  let color = '#22c55e'; // green
                  if (pred.value > 0.7) color = '#ef4444'; // red
                  else if (pred.value > 0.4) color = '#f59e0b'; // amber
                  
                  return (
                    <g key={idx}>
                      <circle 
                        cx={`${x}%`} 
                        cy={`${y}%`} 
                        r="5" 
                        fill={color} 
                        stroke="white" 
                        strokeWidth="2" 
                        className="cursor-pointer hover:r-6 transition-all"
                      >
                        <title>{`${new Date(pred.timestamp).toLocaleTimeString()}\nTraffic: ${pred.value.toFixed(2)}`}</title>
                      </circle>
                    </g>
                  );
                })}
              </svg>

              {/* X-axis labels */}
              <div className="absolute bottom-0 left-0 right-0 flex justify-between text-xs text-slate-600">
                {avgPredictions.slice(0, 24).filter((_, i) => i % 4 === 0).map((pred, idx) => (
                  <span key={idx} className="font-medium">
                    {new Date(pred.timestamp).toLocaleTimeString('en-US', { hour: 'numeric' })}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="mt-4 flex items-center justify-center gap-6 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span className="text-slate-600">Low (&lt;0.4)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-amber-500"></div>
              <span className="text-slate-600">Medium (0.4-0.7)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span className="text-slate-600">High (&gt;0.7)</span>
            </div>
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg border border-green-200">
            <p className="text-xs font-semibold text-green-700 uppercase">Minimum</p>
            <p className="text-2xl font-bold text-green-900 mt-1">{Math.min(...avgPredictions.map(p => p.value)).toFixed(2)}</p>
          </div>
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg border border-blue-200">
            <p className="text-xs font-semibold text-blue-700 uppercase">Average</p>
            <p className="text-2xl font-bold text-blue-900 mt-1">
              {(avgPredictions.reduce((sum, p) => sum + p.value, 0) / avgPredictions.length).toFixed(2)}
            </p>
          </div>
          <div className="bg-gradient-to-br from-red-50 to-red-100 p-4 rounded-lg border border-red-200">
            <p className="text-xs font-semibold text-red-700 uppercase">Maximum</p>
            <p className="text-2xl font-bold text-red-900 mt-1">{Math.max(...avgPredictions.map(p => p.value)).toFixed(2)}</p>
          </div>
        </div>
      </div>
    );
  };

  const renderPollutionForecast = () => {
    if (!forecast?.area_forecasts || forecast.area_forecasts.length === 0) {
      return (
        <div className="text-center py-8">
          <svg className="w-16 h-16 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
          </svg>
          <p className="text-slate-600 text-sm">Generating air quality forecast...</p>
          <p className="text-xs text-slate-500 mt-2">AI models are analyzing pollution patterns</p>
        </div>
      );
    }

    // Calculate average AQI across all areas for each time slot
    const timeSlots = forecast.area_forecasts[0]?.predictions || [];
    const avgPredictions = timeSlots.map((_, timeIndex) => {
      const timestamp = timeSlots[timeIndex].timestamp;
      const values = forecast.area_forecasts
        .map(area => area.predictions[timeIndex]?.aqi)
        .filter(v => v !== undefined);
      
      const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
      
      return { timestamp, value: avg };
    });

    const maxAQI = 200;

    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-r from-green-50 to-teal-50 p-4 rounded-lg border border-green-200">
          <h3 className="text-base font-bold text-green-900 flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
            </svg>
            Air Quality Index (AQI) - Bengaluru
          </h3>
          <p className="text-sm text-green-700 mt-1">City-wide average across {forecast.area_forecasts.length} areas</p>
        </div>

        {/* Line Chart */}
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <div className="relative h-80">
            {/* Y-axis */}
            <div className="absolute left-0 top-0 bottom-8 w-16 flex flex-col justify-between text-sm text-slate-600 font-medium">
              <span className="text-red-600">200</span>
              <span className="text-orange-600">150</span>
              <span className="text-yellow-600">100</span>
              <span className="text-yellow-600">50</span>
              <span className="text-green-600">0</span>
            </div>
            
            {/* Chart area */}
            <div className="ml-16 mr-4 h-full pb-8 relative">
              {/* AQI zones background */}
              <div className="absolute inset-0 mb-8">
                <div className="absolute top-0 w-full h-1/4 bg-red-100 opacity-20"></div>
                <div className="absolute top-1/4 w-full h-1/4 bg-orange-100 opacity-20"></div>
                <div className="absolute top-1/2 w-full h-1/4 bg-yellow-100 opacity-20"></div>
                <div className="absolute top-3/4 w-full h-1/4 bg-green-100 opacity-20"></div>
              </div>

              {/* Grid lines */}
              <div className="absolute inset-0 mb-8 flex flex-col justify-between">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="border-t border-slate-200"></div>
                ))}
              </div>

              {/* SVG for line and area */}
              <svg className="absolute inset-0 w-full h-full mb-8" preserveAspectRatio="none">
                {/* Gradient definitions */}
                <defs>
                  <linearGradient id="aqiGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
                  </linearGradient>
                </defs>
                
                {/* Area under the line */}
                <path
                  d={`M 0,100 ${avgPredictions.slice(0, 24).map((pred, idx) => {
                    const x = (idx / 23) * 100;
                    const y = 100 - ((pred.value / maxAQI) * 100);
                    return `L ${x},${y}`;
                  }).join(' ')} L 100,100 Z`}
                  fill="url(#aqiGradient)"
                />
                
                {/* Line */}
                <polyline
                  points={avgPredictions.slice(0, 24).map((pred, idx) => {
                    const x = (idx / 23) * 100;
                    const y = 100 - ((pred.value / maxAQI) * 100);
                    return `${x}%,${y}%`;
                  }).join(' ')}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="drop-shadow-md"
                />
                
                {/* Data points */}
                {avgPredictions.slice(0, 24).map((pred, idx) => {
                  const x = (idx / 23) * 100;
                  const y = 100 - ((pred.value / maxAQI) * 100);
                  let color = '#22c55e'; // green
                  if (pred.value > 150) color = '#ef4444'; // red
                  else if (pred.value > 100) color = '#f97316'; // orange
                  else if (pred.value > 50) color = '#eab308'; // yellow
                  
                  return (
                    <g key={idx}>
                      <circle 
                        cx={`${x}%`} 
                        cy={`${y}%`} 
                        r="5" 
                        fill={color} 
                        stroke="white" 
                        strokeWidth="2" 
                        className="cursor-pointer hover:r-6 transition-all"
                      >
                        <title>{`${new Date(pred.timestamp).toLocaleTimeString()}\nAQI: ${pred.value.toFixed(0)}`}</title>
                      </circle>
                    </g>
                  );
                })}
              </svg>

              {/* X-axis labels */}
              <div className="absolute bottom-0 left-0 right-0 flex justify-between text-xs text-slate-600">
                {avgPredictions.slice(0, 24).filter((_, i) => i % 4 === 0).map((pred, idx) => (
                  <span key={idx} className="font-medium">
                    {new Date(pred.timestamp).toLocaleTimeString('en-US', { hour: 'numeric' })}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* AQI Legend */}
          <div className="mt-4 flex items-center justify-center gap-4 text-xs flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span className="text-slate-600 font-medium">Good (0-50)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <span className="text-slate-600 font-medium">Moderate (51-100)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-orange-500"></div>
              <span className="text-slate-600 font-medium">Unhealthy (101-150)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span className="text-slate-600 font-medium">Hazardous (150+)</span>
            </div>
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg border border-green-200">
            <p className="text-xs font-semibold text-green-700 uppercase">Best</p>
            <p className="text-2xl font-bold text-green-900 mt-1">{Math.min(...avgPredictions.map(p => p.value)).toFixed(0)}</p>
            <p className="text-xs text-green-600 mt-1">AQI</p>
          </div>
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg border border-blue-200">
            <p className="text-xs font-semibold text-blue-700 uppercase">Average</p>
            <p className="text-2xl font-bold text-blue-900 mt-1">
              {(avgPredictions.reduce((sum, p) => sum + p.value, 0) / avgPredictions.length).toFixed(0)}
            </p>
            <p className="text-xs text-blue-600 mt-1">AQI</p>
          </div>
          <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-4 rounded-lg border border-orange-200">
            <p className="text-xs font-semibold text-orange-700 uppercase">Worst</p>
            <p className="text-2xl font-bold text-orange-900 mt-1">{Math.max(...avgPredictions.map(p => p.value)).toFixed(0)}</p>
            <p className="text-xs text-orange-600 mt-1">AQI</p>
          </div>
        </div>
      </div>
    );
  };

  const renderWeatherForecast = () => {
    if (!weatherForecast?.forecast || weatherForecast.forecast.length === 0) {
      return <p className="text-slate-600 text-sm">No weather forecast available</p>;
    }

    return (
      <div className="space-y-4">
        {weatherForecast.forecast.map((day, idx) => (
          <div key={idx} className="bg-white p-4 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="font-semibold text-gray-900">{new Date(day.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                <p className="text-xs text-slate-500">{day.condition}</p>
              </div>
              <img src={day.icon} alt={day.condition} className="w-12 h-12" />
            </div>
            
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-slate-500 text-xs">High</p>
                <p className="font-semibold text-red-600">{day.max_temp.toFixed(1)}°C</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs">Low</p>
                <p className="font-semibold text-blue-600">{day.min_temp.toFixed(1)}°C</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs">Humidity</p>
                <p className="font-semibold text-gray-700">{day.avg_humidity}%</p>
              </div>
            </div>

            {day.hourly && day.hourly.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-700 mb-2">Hourly Forecast</p>
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {day.hourly.filter((_, i) => i % 3 === 0).map((hour, hIdx) => (
                    <div key={hIdx} className="flex-shrink-0 text-center bg-slate-50 p-2 rounded min-w-[70px]">
                      <p className="text-xs text-slate-600">{new Date(hour.time).toLocaleTimeString('en-US', { hour: 'numeric' })}</p>
                      <img src={hour.icon} alt={hour.condition} className="w-8 h-8 mx-auto my-1" />
                      <p className="text-sm font-semibold">{hour.temp.toFixed(0)}°</p>
                      <p className="text-xs text-slate-500">{hour.chance_of_rain}%</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="bg-slate-100 p-4 rounded-lg">
      <h4 className="text-sm font-semibold text-slate-700 mb-3">
        {hours}-Hour Forecast for Bengaluru
      </h4>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-4 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('traffic')}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'traffic'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Traffic
        </button>
        <button
          onClick={() => setActiveTab('pollution')}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'pollution'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Air Quality
        </button>
        <button
          onClick={() => setActiveTab('weather')}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'weather'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Weather
        </button>
      </div>

      {/* Tab Content */}
      <div className="max-h-[600px] overflow-y-auto">
        {activeTab === 'traffic' && renderTrafficForecast()}
        {activeTab === 'pollution' && renderPollutionForecast()}
        {activeTab === 'weather' && renderWeatherForecast()}
      </div>
    </div>
  );
}

export default ForecastPanel;
