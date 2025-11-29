import { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { fetchCityData, runTrafficSimulation, runPollutionSimulation, getConfig } from '../services/api';

const customMapStyles = `
  .leaflet-tooltip, .leaflet-popup { background-color: transparent !important; border: none !important; box-shadow: none !important; }
  .custom-popup .leaflet-popup-content-wrapper { background-color: #ffffff; color: #1f2937; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
  .custom-popup .leaflet-popup-tip { background-color: #ffffff; }
  .traffic-marker { border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.7); box-shadow: 0 0 8px rgba(0, 0, 0, 0.5); transition: transform 0.2s ease-in-out; }
  .traffic-marker:hover { transform: scale(1.2); }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.6); } 70% { box-shadow: 0 0 0 15px rgba(239, 68, 68, 0); } 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); } }
  .pulse-animation { animation: pulse 2s infinite; }
`;

function SimulationView() {
  const [baselineData, setBaselineData] = useState(null);
  const [cityData, setCityData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [error, setError] = useState(null);
  const [simulationResults, setSimulationResults] = useState(null);
  const [simulationType, setSimulationType] = useState(null);
  const [config, setConfig] = useState({});
  
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const polylinesRef = useRef([]);

  useEffect(() => {
    // Load config
    const loadConfig = async () => {
      try {
        const configData = await getConfig();
        setConfig(configData);
      } catch (err) {
        console.error('Error loading config:', err);
        // Fallback if API fails
        const tomtomApiKey = "GdzAXnB8YbZej5BJhqbCH65HEmCMtgxp";
        setConfig({ tomtom_api_key: tomtomApiKey });
      }
    };
    loadConfig();
    
    // Load city data
    const loadCityData = async () => {
      try {
        setLoading(true);
        const data = await fetchCityData();
        setBaselineData(data);
        setCityData(data);
        setLoading(false);
      } catch (err) {
        setError('Failed to load city data. Please try again later.');
        setLoading(false);
      }
    };
    loadCityData();
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current && mapRef.current) {
      mapInstanceRef.current = L.map(mapRef.current, { zoomControl: false }).setView([12.9716, 77.5946], 12);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        subdomains: 'abcd', maxZoom: 20
      }).addTo(mapInstanceRef.current);
      L.control.zoom({ position: 'topright' }).addTo(mapInstanceRef.current);
    }
    if (cityData && mapInstanceRef.current) {
      updateMapWithData(cityData);
    }
  }, [cityData]);

  const getTrafficStyles = (index) => {
    if (index < 0.4) return { color: '#22c55e', severity: 'low' };
    if (index < 0.7) return { color: '#f59e0b', severity: 'medium' };
    return { color: '#ef4444', severity: 'high' };
  };
  const getAqiSeverity = (aqi) => {
    if (!aqi) return 'good'; // Add check for null/undefined AQI
    if (aqi <= 50) return 'good';
    if (aqi <= 100) return 'moderate';
    if (aqi <= 150) return 'unhealthy';
    return 'hazardous';
  }
  const getCongestionColor = (level) => {
    if (level < 0.5) return '#22c55e';
    if (level < 0.8) return '#f59e0b';
    return '#ef4444';
  };
  
  const updateMapWithData = (data) => {
    if (!mapInstanceRef.current) return;
    markersRef.current.forEach(marker => marker.remove());
    polylinesRef.current.forEach(line => line.remove());
    markersRef.current = [];
    polylinesRef.current = [];

    data.areas.forEach(area => {
      const { color, severity } = getTrafficStyles(area.traffic_index);
      const aqiSeverity = getAqiSeverity(area.aqi);
      const pulseClass = (severity === 'high' || aqiSeverity === 'hazardous') ? 'pulse-animation' : '';

      const icon = L.divIcon({
        className: 'traffic-marker-container',
        html: `<div class="traffic-marker ${pulseClass}" style="background-color: ${color}; width: 18px; height: 18px;"></div>`,
        iconSize: [18, 18], iconAnchor: [9, 9]
      });

      const marker = L.marker([area.lat, area.lon], { icon }).addTo(mapInstanceRef.current);
      
      const popupContent = `
        <div class="p-2 max-w-xs text-sm text-gray-800">
          <h3 class="font-bold text-lg text-black mb-2">${area.name}</h3>
          <p>Traffic Index: <span class="font-bold">${area.traffic_index}</span></p>
          ${area.aqi ? `<p>AQI: <span class="font-bold">${area.aqi}</span></p>` : ''}
        </div>
      `;
      marker.bindPopup(popupContent, { className: 'custom-popup' });
      markersRef.current.push(marker);
    });

    data.roads.forEach(road => {
      const startArea = data.areas.find(a => a.name === road.start);
      const endArea = data.areas.find(a => a.name === road.end);
      if (startArea && endArea) {
        const congestionLevel = road.current_load / road.capacity;
        const color = getCongestionColor(congestionLevel);
        const polyline = L.polyline([[startArea.lat, startArea.lon], [endArea.lat, endArea.lon]], {
          color: color, weight: 2 + (congestionLevel * 6), opacity: 0.85
        }).addTo(mapInstanceRef.current);
        polylinesRef.current.push(polyline);
      }
    });
  };

  const handleRunSimulation = async (type, ...params) => {
    try {
      setIsSimulating(true);
      setError(null);
      setSimulationType(type);
      const apiCall = type === 'traffic' ? runTrafficSimulation : runPollutionSimulation;
      const results = await apiCall(...params);
      setCityData(results);
      setSimulationResults(results);
    } catch (err) {
      setError(`Failed to run ${type} simulation. Please try again.`);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleReset = () => {
    setCityData(baselineData);
    setSimulationResults(null);
    setSimulationType(null);
  };
  
  if (loading) {
      return <div className="flex justify-center items-center h-screen bg-gray-100 text-gray-800 text-xl">Loading Simulation Environment...</div>;
  }
  
  if (error && !baselineData) {
      return <div className="flex justify-center items-center h-screen bg-gray-100 text-red-600 text-xl">{error}</div>;
  }

  return (
    <div className="bg-gray-100 text-gray-800 p-4 md:p-6 h-full flex flex-col">
      <style>{customMapStyles}</style>
      
      <header className="mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Scenario Planning & Simulation</h1>
        <p className="text-sm text-slate-600">
          Test potential impacts of traffic and pollution events using AI-powered models with seasonal and temporal patterns
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-grow min-h-0">
        <div className="lg:col-span-3 bg-white p-4 rounded-lg shadow-lg flex flex-col h-full">
          <SimulationControls onRun={handleRunSimulation} onReset={handleReset} isSimulating={isSimulating} />
        </div>
        
        <div className="lg:col-span-6 rounded-lg shadow-2xl overflow-hidden relative">
           <div ref={mapRef} className="w-full h-full bg-gray-200"></div>
           {isSimulating && (
            <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[1001]">
              <div className="text-center text-white">
                 <svg className="animate-spin h-8 w-8 text-white mx-auto mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>
                 <p className="text-lg font-semibold">Running Simulation...</p>
              </div>
            </div>
           )}
        </div>
        
        <div className="lg:col-span-3 bg-white p-4 rounded-lg shadow-lg flex flex-col h-full overflow-y-auto">
          <SimulationResults 
            baselineData={baselineData} 
            results={simulationResults}
            type={simulationType}
          />
        </div>
      </div>
    </div>
  );
}

const SimulationControls = ({ onRun, onReset, isSimulating }) => {
  const [activeTab, setActiveTab] = useState('traffic');
  const [trafficDuration, setTrafficDuration] = useState(3);
  const [trafficIntensity, setTrafficIntensity] = useState(1.5);
  const [pollutionDuration, setPollutionDuration] = useState(6);
  const [emissionFactor, setEmissionFactor] = useState(1.8);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (activeTab === 'traffic') {
      onRun('traffic', trafficDuration, trafficIntensity);
    } else {
      onRun('pollution', pollutionDuration, emissionFactor);
    }
  };
  
  const TabButton = ({ name, label }) => (
    <button
      onClick={() => setActiveTab(name)}
      type="button"
      className={`px-4 py-2 text-sm font-semibold w-full rounded-md transition-colors ${
        activeTab === name ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
      }`}
    >{label}</button>
  );
  
  const RangeInput = ({ label, value, ...props }) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}: <span className="font-bold text-gray-900">{value}</span></label>
      <input type="range" value={value} {...props} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer range-lg accent-blue-500"/>
    </div>
  );

  return (
    <>
      <h2 className="text-xl font-bold text-gray-900 border-b border-gray-200 pb-2 mb-4">Parameters</h2>
      <div className="grid grid-cols-2 gap-2 mb-6">
        <TabButton name="traffic" label="Traffic" />
        <TabButton name="pollution" label="Pollution" />
      </div>

      <div className="mb-3 bg-blue-50 text-blue-700 p-2 rounded-lg text-xs">
        <svg className="inline-block w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
        </svg>
        Powered by ML models that consider time patterns, seasonal effects, and spatial correlations
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 flex-grow flex flex-col">
        {activeTab === 'traffic' && (
          <div className="space-y-6">
            <h3 className="font-semibold text-lg text-gray-900">Traffic Event</h3>
            <RangeInput label="Duration (hours)" value={trafficDuration} min="1" max="24" step="1" onChange={(e) => setTrafficDuration(Number(e.target.value))} />
            <RangeInput label="Intensity Multiplier" value={trafficIntensity} min="0.5" max="3" step="0.1" onChange={(e) => setTrafficIntensity(Number(e.target.value))} />
          </div>
        )}

        {activeTab === 'pollution' && (
          <div className="space-y-6">
            <h3 className="font-semibold text-lg text-gray-900">Pollution Event</h3>
            <RangeInput label="Duration (hours)" value={pollutionDuration} min="1" max="48" step="1" onChange={(e) => setPollutionDuration(Number(e.target.value))} />
            <RangeInput label="Emission Factor" value={emissionFactor} min="0.5" max="5" step="0.1" onChange={(e) => setEmissionFactor(Number(e.target.value))} />
          </div>
        )}
        
        <div className="mt-auto pt-6 space-y-3">
          <button type="submit" disabled={isSimulating} className="w-full flex justify-center items-center py-2.5 px-4 text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors">
            {isSimulating ? 'Running...' : 'Run Simulation'}
          </button>
          <button type="button" onClick={onReset} disabled={isSimulating} className="w-full py-2.5 px-4 text-sm font-medium rounded-md text-gray-700 bg-gray-200 hover:bg-gray-300 disabled:opacity-50 transition-colors">
            Reset to Baseline
          </button>
        </div>
      </form>
    </>
  );
};

const SimulationResults = ({ baselineData, results, type }) => {
  if (!results) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center text-gray-500">
        <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path>
        </svg>
        <h2 className="text-lg font-semibold text-gray-700">Awaiting Simulation</h2>
        <p className="text-sm">Run a simulation to analyze its impact on the city.</p>
      </div>
    );
  }

  const analysis = useMemo(() => {
    let totalTrafficDelta = 0;
    let totalAqiDelta = 0;
    const impactedAreas = results.areas.map(current => {
      const baseline = baselineData.areas.find(b => b.name === current.name);
      const traffic_delta = current.traffic_index - baseline.traffic_index;
      const aqi_delta = (current.aqi || 0) - (baseline.aqi || 0);
      totalTrafficDelta += traffic_delta;
      totalAqiDelta += aqi_delta;
      return { name: current.name, traffic_delta, aqi_delta };
    });
    
    const avgTrafficDelta = totalTrafficDelta / results.areas.length;
    const avgAqiDelta = totalAqiDelta / results.areas.length;
    
    const sortKey = type === 'traffic' ? 'traffic_delta' : 'aqi_delta';
    impactedAreas.sort((a, b) => b[sortKey] - a[sortKey]);
    
    return {
      avgTrafficDelta,
      avgAqiDelta,
      hotspots: impactedAreas.slice(0, 5)
    };
  }, [results, baselineData, type]);

  const StatCard = ({ title, value, unit }) => {
    const isNegative = value < 0;
    const colorClass = value > 0.05 ? 'text-red-600' : isNegative ? 'text-green-600' : 'text-gray-800';
    return (
      <div className="bg-gray-100 p-3 rounded-lg text-center">
        <p className="text-sm text-gray-600">{title}</p>
        <p className={`text-2xl font-bold ${colorClass}`}>
          {value > 0 ? '+' : ''}{value.toFixed(2)}
          <span className="text-lg ml-1">{unit}</span>
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-900 border-b border-gray-200 pb-2">Impact Analysis</h2>
      
      <div>
        <h3 className="text-sm font-semibold text-gray-600 mb-2 uppercase">City-Wide Average Change</h3>
        <div className="grid grid-cols-2 gap-3">
          <StatCard title="Traffic Index" value={analysis.avgTrafficDelta} unit="" />
          <StatCard title="AQI" value={analysis.avgAqiDelta} unit="pts" />
        </div>
      </div>
      
      <div>
        <h3 className="text-sm font-semibold text-gray-600 mb-2 uppercase">Top 5 Most Affected Areas</h3>
        <div className="space-y-2">
          {analysis.hotspots.map(area => (
            <div key={area.name} className="bg-gray-100 p-3 rounded-lg">
              <p className="font-semibold text-gray-900">{area.name}</p>
              <div className="flex justify-between text-sm mt-1">
                <span className="text-gray-600">Traffic Change:</span>
                <span className={`font-bold ${area.traffic_delta > 0.05 ? 'text-red-600' : 'text-gray-800'}`}>
                  {area.traffic_delta >= 0 ? '+' : ''}{area.traffic_delta.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">AQI Change:</span>
                <span className={`font-bold ${area.aqi_delta > 5 ? 'text-red-600' : 'text-gray-800'}`}>
                  {area.aqi_delta >= 0 ? '+' : ''}{area.aqi_delta.toFixed(0)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SimulationView;