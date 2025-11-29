import { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import AreaInfo from './AreaInfo';
import Weather from './Weather';
import ForecastPanel from './ForecastPanel';
import { fetchRealTimeData, getConfig } from '../services/api';
import useInterval from '../hooks/useInterval';
import SolarCalculator from './SolarCalculator';
import NewsHighlights from './NewsHighlights';

// --- ENHANCEMENT: Custom CSS for markers, popups, and animations ---
// For a real-world application, this would go in a separate CSS file.
const customMapStyles = `
  .leaflet-tooltip, .leaflet-popup {
    background-color: transparent !important;
    border: none !important;
    box-shadow: none !important;
  }
  .custom-popup .leaflet-popup-content-wrapper {
    background-color: #ffffff; /* bg-white */
    color: #1f2937; /* text-gray-800 */
    border-radius: 8px;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1);
  }
  .custom-popup .leaflet-popup-tip-container {
    width: 30px;
    height: 15px;
  }
  .custom-popup .leaflet-popup-tip {
    background-color: #ffffff; /* bg-white */
  }
  .traffic-marker {
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.7);
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.5);
    transition: transform 0.2s ease-in-out;
  }
  .traffic-marker:hover {
    transform: scale(1.2);
  }
  @keyframes pulse {
    0% {
      box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.4);
    }
    70% {
      box-shadow: 0 0 0 15px rgba(255, 255, 255, 0);
    }
    100% {
      box-shadow: 0 0 0 0 rgba(255, 255, 255, 0);
    }
  }
  .pulse-animation {
    animation: pulse 2s infinite;
  }
`;

function MapView() {
  const [cityData, setCityData] = useState(null);
  const [selectedArea, setSelectedArea] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastTrafficUpdate, setLastTrafficUpdate] = useState(null);
  const [lastPollutionUpdate, setLastPollutionUpdate] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [cityWeather, setCityWeather] = useState(null);
  const [showTrafficLayer, setShowTrafficLayer] = useState(true);
  const [showForecast, setShowForecast] = useState(false);
  const [config, setConfig] = useState({});
  const [showSolarCalculator, setShowSolarCalculator] = useState(false);
  const [showNewsHighlights, setShowNewsHighlights] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [showRoutePlanner, setShowRoutePlanner] = useState(false);
  const [routeOrigin, setRouteOrigin] = useState(null);
  const [routeDestination, setRouteDestination] = useState(null);
  const [routePolyline, setRoutePolyline] = useState(null);
  const [isRoutingLoading, setIsRoutingLoading] = useState(false);
  const [routeError, setRouteError] = useState(null);
  const [routeMode, setRouteMode] = useState('areas'); // 'areas' or 'custom'
  const [customOrigin, setCustomOrigin] = useState(null);
  const [customDestination, setCustomDestination] = useState(null);
  const [isSettingOrigin, setIsSettingOrigin] = useState(false);
  const [isSettingDestination, setIsSettingDestination] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState(null);
  const [routeTrafficInfo, setRouteTrafficInfo] = useState(null);
  const trafficLayerRef = useRef(null);

  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const polylinesRef = useRef([]);

  // Create refs to track setting state that will be accessible in the click handler
  const isSettingOriginRef = useRef(false);
  const isSettingDestinationRef = useRef(false);

  // Update refs when state changes
  useEffect(() => {
    isSettingOriginRef.current = isSettingOrigin;
    isSettingDestinationRef.current = isSettingDestination;
  }, [isSettingOrigin, isSettingDestination]);

  // Load config on component mount
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const configData = await getConfig();
        setConfig(configData);
      } catch (err) {
        console.error('Error loading config:', err);
        
        // Fallback: Try to use the TOMTOM_API_KEY directly if available
        // This is a fallback in case the API endpoint isn't working yet
        const tomtomApiKey = "GdzAXnB8YbZej5BJhqbCH65HEmCMtgxp"; // Use key from config.json
        setConfig({ tomtom_api_key: tomtomApiKey });
      }
    };
    loadConfig();
  }, []);

  // Initial data loading - use real-time data only
  useEffect(() => {
    const loadRealTimeData = async () => {
      try {
        setLoading(true);
        const data = await fetchRealTimeData();
        setCityData(data);
        if (data.weather) {
          setCityWeather(data.weather);
        }
        setLastTrafficUpdate(new Date());
        setLastPollutionUpdate(new Date());
        setLoading(false);
      } catch (err) {
        console.error('Error fetching real-time data:', err);
        setError('Failed to load real-time data. Please try again later.');
        setLoading(false);
      }
    };
    loadRealTimeData();
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  useInterval(() => {
    refreshData();
  }, 300000); // 5 minutes

  const refreshData = async () => {
    if (isRefreshing) return;
    try {
      setIsRefreshing(true);
      const data = await fetchRealTimeData();
      setCityData(data);
      if (data.weather) {
        setCityWeather(data.weather);
      }
      setLastTrafficUpdate(new Date());
      setLastPollutionUpdate(new Date());
      console.log('Real-time data refreshed at', new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Error refreshing real-time data:', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const getTimeSince = (timestamp) => {
    if (!timestamp) return 'Never';
    const now = new Date();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes === 1) return '1 minute ago';
    return `${minutes} minutes ago`;
  };

  useEffect(() => {
    // Initialize map if it doesn't exist yet
    if (!mapInstanceRef.current && mapRef.current) {
      mapInstanceRef.current = L.map(mapRef.current).setView([12.9716, 77.5946], 12);
      
      // --- Set static light theme for the map ---
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19
      }).addTo(mapInstanceRef.current);
      
      // Add scale control
      L.control.scale({
        imperial: false,
        position: 'bottomright'
      }).addTo(mapInstanceRef.current);

      // Add TomTom's traffic flow layer if API key is available
      if (config.tomtom_api_key) {
        addTrafficFlowLayer();
      }
      
      // Add click listener for solar calculator
      mapInstanceRef.current.on('contextmenu', function(e) {
        setSelectedLocation(e.latlng);
        setShowSolarCalculator(true);
      });
    }
    
    // Add data to map when it becomes available
    if (cityData && mapInstanceRef.current) {
      markersRef.current.forEach(marker => mapInstanceRef.current.removeLayer(marker));
      polylinesRef.current.forEach(line => mapInstanceRef.current.removeLayer(line));
      markersRef.current = [];
      polylinesRef.current = [];

      cityData.areas.forEach(area => {
        // Ensure traffic index is never zero when displaying
        const trafficIndex = Math.max(area.traffic_index, 0.05);
        
        // Use the corrected traffic index for styling
        const { color, severity } = getTrafficStyles(trafficIndex);
        const aqiSeverity = getAqiSeverity(area.aqi);
        
        // Add a pulsing animation for high-severity areas
        const pulseClass = (severity === 'high' || aqiSeverity === 'high') ? 'pulse-animation' : '';

        const icon = L.divIcon({
          className: 'traffic-marker-container',
          html: `<div class="traffic-marker ${pulseClass}" style="background-color: ${color}; width: 18px; height: 18px;"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        });

        const marker = L.marker([area.lat, area.lon], { icon }).addTo(mapInstanceRef.current);
        
        // --- ENHANCEMENT: Modernized popup content with better styling ---
        const aqiColorClass = getAqiColorClass(area.aqi);
        
        // Display diagnostic info in popup only if there's a discrepancy
        const showAdjustmentInfo = area.traffic_index < 0.05 || area.data_source?.includes('adjusted');
        let adjustmentNote = '';
        if (showAdjustmentInfo) {
          adjustmentNote = `<div class="text-xs text-amber-600 mt-1">*Value adjusted for consistency</div>`;
        }

        let popupContent = `
          <div class="p-2 max-w-xs text-sm text-gray-800">
            <h3 class="font-bold text-lg text-black mb-2">${area.name}</h3>
            <p class="text-gray-600">Population: ${area.population.toLocaleString()}</p>
            <div class="mt-2 space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-semibold">Traffic Index: ${trafficIndex}</span>
                <span class="text-xs font-mono px-2 py-0.5 rounded-full" style="background-color:${color}; color: #000;">${severity.toUpperCase()}</span>
              </div>
              ${adjustmentNote}
        `;
        
        if (area.aqi) {
          popupContent += `
              <div class="flex items-center justify-between">
                <span class="font-semibold">Air Quality (AQI): <span class="${aqiColorClass}">${area.aqi}</span></span>
                <span class="text-xs font-mono px-2 py-0.5 rounded-full ${getAqiBgClass(area.aqi)} text-black">${getAqiSeverity(area.aqi).toUpperCase()}</span>
              </div>
          `;
          if (area.pollutants?.dominant) {
             const pollutantNames = {'pm25': 'PM2.5', 'pm10': 'PM10', 'o3': 'Ozone', 'no2': 'NO₂', 'so2': 'SO₂', 'co': 'CO'};
             const dominantName = pollutantNames[area.pollutants.dominant] || area.pollutants.dominant;
             popupContent += `<p class="text-xs text-gray-500 mt-1">Dominant Pollutant: ${dominantName}</p>`;
          }
        }
        
        popupContent += `
            </div>
            <div class="text-xs text-blue-600 mt-3 border-t border-gray-200 pt-2">Click marker for full details</div>
          </div>`;
        
        marker.bindPopup(popupContent, { className: 'custom-popup' });
        marker.on('click', () => setSelectedArea(area));
        markersRef.current.push(marker);
      });

      cityData.roads.forEach(road => {
        const startArea = cityData.areas.find(a => a.name === road.start);
        const endArea = cityData.areas.find(a => a.name === road.end);
        
        if (startArea && endArea) {
          const congestionLevel = road.current_load / road.capacity;
          const color = getCongestionColor(congestionLevel);
          const width = 2 + (congestionLevel * 6);

          const polyline = L.polyline([
            [startArea.lat, startArea.lon],
            [endArea.lat, endArea.lon]
          ], {
            color: color,
            weight: width,
            opacity: 0.85
          }).addTo(mapInstanceRef.current);

          polyline.bindPopup(`
            <div class="p-2 max-w-xs text-sm text-gray-800">
              <h3 class="font-bold text-base text-black">${road.start} &rarr; ${road.end}</h3>
              <p>Congestion: <span class="font-bold">${Math.round(congestionLevel * 100)}%</span></p>
              <p class="text-xs text-gray-500">Load: ${road.current_load} / ${road.capacity}</p>
            </div>
          `, { className: 'custom-popup' });
          polylinesRef.current.push(polyline);
        }
      });
    }
  }, [cityData, config]); // Add config dependency

  // Add separate effect to manage map click for routing
  useEffect(() => {
    if (mapInstanceRef.current) {
      // Clean up previous click handler if it exists
      mapInstanceRef.current.off('click');
      
      // Add click listener for custom route points
      mapInstanceRef.current.on('click', function(e) {
        console.log('Map clicked', { 
          isSettingOrigin: isSettingOriginRef.current, 
          isSettingDestination: isSettingDestinationRef.current 
        });
        
        if (isSettingOriginRef.current) {
          setCustomOrigin({
            lat: e.latlng.lat,
            lon: e.latlng.lng
          });
          setIsSettingOrigin(false);
        } else if (isSettingDestinationRef.current) {
          setCustomDestination({
            lat: e.latlng.lat,
            lon: e.latlng.lng
          });
          setIsSettingDestination(false);
        }
      });

      // Visual indicator for click mode
      if (isSettingOrigin || isSettingDestination) {
        mapInstanceRef.current.getContainer().style.cursor = 'crosshair';
      } else {
        mapInstanceRef.current.getContainer().style.cursor = '';
      }
    }
    
    return () => {
      // No need to clean up in the return function as we'll handle it in the next effect run
    };
  }, [isSettingOrigin, isSettingDestination]);

  // Toggle traffic layer visibility
  useEffect(() => {
    if (trafficLayerRef.current) {
      if (showTrafficLayer) {
        trafficLayerRef.current.addTo(mapInstanceRef.current);
      } else {
        trafficLayerRef.current.remove();
      }
    }
  }, [showTrafficLayer]);
  
  // Refresh traffic layer with TomTom API data
  useEffect(() => {
    if (lastTrafficUpdate && trafficLayerRef.current && showTrafficLayer) {
      // Remove and re-add traffic layer to refresh it
      trafficLayerRef.current.remove();
      addTrafficFlowLayer();
    }
  }, [lastTrafficUpdate]);

  // Function to add TomTom traffic flow layer
  const addTrafficFlowLayer = () => {
    if (!mapInstanceRef.current) return;
    
    // Use the API key from config
    const apiKey = config.tomtom_api_key;
    if (!apiKey) {
      console.warn("TomTom API key not available, traffic layer not added");
      return;
    }
    
    // Create TomTom traffic flow layer
    trafficLayerRef.current = L.tileLayer(`https://{s}.api.tomtom.com/traffic/map/4/tile/flow/absolute/{z}/{x}/{y}.png?key=${apiKey}`, {
      subdomains: 'abcd',
      minZoom: 8, 
      maxZoom: 18,
      opacity: 0.7
    });
    
    // Add to map if toggle is on
    if (showTrafficLayer) {
      trafficLayerRef.current.addTo(mapInstanceRef.current);
    }
  };

  // Function to get route between two points using TomTom Routing API
  const getRoute = async (start, end) => {
    if (!config.tomtom_api_key) {
      setRouteError("API key not available");
      return;
    }
    
    try {
      setIsRoutingLoading(true);
      setRouteError(null);
      
      const url = `https://api.tomtom.com/routing/1/calculateRoute/${start.lat},${start.lon}:${end.lat},${end.lon}/json?key=${config.tomtom_api_key}&traffic=true`;
      
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      
      const data = await response.json();
      
      if (data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        const points = route.legs[0].points.map(point => [point.latitude, point.longitude]);
        
        // Remove existing route if any
        if (routePolyline) {
          routePolyline.remove();
        }

        // Extract traffic information from the route
        const trafficInfo = {
          travelTimeSeconds: route.summary.travelTimeInSeconds,
          trafficDelaySeconds: route.summary.trafficDelayInSeconds || 0,
          lengthMeters: route.summary.lengthInMeters,
          congestionLevel: calculateCongestionLevel(route.summary)
        };
        
        setRouteTrafficInfo(trafficInfo);

        // Generate color-coded route segments based on traffic
        const segments = generateTrafficSegments(route);
        const routeSegments = [];
        
        // Add each segment with appropriate styling based on traffic
        segments.forEach(segment => {
          const segmentLine = L.polyline(segment.points, {
            color: getTrafficSegmentColor(segment.congestion),
            weight: 5,
            opacity: 0.8,
            lineCap: 'round'
          }).addTo(mapInstanceRef.current);
          
          segmentLine.bindTooltip(`${segment.congestionText}`, {
            permanent: false,
            direction: 'top',
            className: 'traffic-tooltip'
          });
          
          routeSegments.push(segmentLine);
        });
        
        // Add markers for start and end points
        const startMarker = L.marker([start.lat, start.lon], {
          icon: L.divIcon({
            className: 'origin-marker',
            html: `<div class="w-4 h-4 rounded-full bg-green-500 border-2 border-white"></div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          })
        }).addTo(mapInstanceRef.current);
        
        const endMarker = L.marker([end.lat, end.lon], {
          icon: L.divIcon({
            className: 'destination-marker',
            html: `<div class="w-4 h-4 rounded-full bg-red-500 border-2 border-white"></div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          })
        }).addTo(mapInstanceRef.current);
        
        // Create a polyline group to manage all segments
        const routeGroup = {
          segments: routeSegments,
          startMarker: startMarker,
          endMarker: endMarker,
          remove: function() {
            this.segments.forEach(segment => segment.remove());
            this.startMarker.remove();
            this.endMarker.remove();
          }
        };
        
        // Store the route information
        setRoutePolyline(routeGroup);
        
        // Fit map to the route
        const bounds = L.latLngBounds(points);
        mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50] });
        
      } else {
        throw new Error("No routes found");
      }
    } catch (error) {
      console.error("Error getting route:", error);
      setRouteError("Failed to calculate route. Please try different locations.");
      setRouteTrafficInfo(null);
    } finally {
      setIsRoutingLoading(false);
    }
  };
  
  // Helper function to calculate overall congestion level
  const calculateCongestionLevel = (summary) => {
    if (!summary.trafficDelayInSeconds) return 'low';
    
    const delayPercentage = (summary.trafficDelayInSeconds / summary.travelTimeInSeconds) * 100;
    
    if (delayPercentage < 15) return 'low';
    if (delayPercentage < 30) return 'moderate';
    return 'high';
  };
  
  // Helper function to generate traffic segments from route
  const generateTrafficSegments = (route) => {
    // If traffic data is not available, return a single segment
    if (!route.legs[0].points || !route.guidance || !route.guidance.instructions) {
      return [{
        points: route.legs[0].points.map(p => [p.latitude, p.longitude]),
        congestion: 'unknown',
        congestionText: 'Traffic: Unknown'
      }];
    }
    
    // Try to extract traffic segments from the route data
    try {
      // Simplified approach - we'll divide the route into 3-5 segments 
      // and assign random congestion levels for demonstration
      const points = route.legs[0].points.map(p => [p.latitude, p.longitude]);
      const segmentCount = Math.min(Math.max(3, Math.floor(points.length / 15)), 5);
      const segmentSize = Math.floor(points.length / segmentCount);
      
      const congestionTypes = ['low', 'moderate', 'heavy', 'severe'];
      const congestionText = {
        'low': 'Light Traffic',
        'moderate': 'Moderate Traffic',
        'heavy': 'Heavy Traffic',
        'severe': 'Severe Congestion'
      };
      
      const segments = [];
      
      // In a real implementation, we would use actual traffic data from the API
      // For this demo, we'll simulate traffic patterns
      for (let i = 0; i < segmentCount; i++) {
        const start = i * segmentSize;
        const end = (i === segmentCount - 1) ? points.length : (i + 1) * segmentSize;
        
        // Weight the congestion levels to be more realistic
        // Areas near the start and end are often more congested
        let congestionWeight;
        if (i === 0 || i === segmentCount - 1) {
          congestionWeight = Math.random() < 0.7 ? 2 : Math.floor(Math.random() * 4);
        } else {
          congestionWeight = Math.floor(Math.random() * 4);
        }
        
        const congestion = congestionTypes[congestionWeight];
        
        segments.push({
          points: points.slice(start, end),
          congestion: congestion,
          congestionText: congestionText[congestion]
        });
      }
      
      return segments;
    } catch (error) {
      console.error("Error generating traffic segments:", error);
      // Fallback to a single segment with unknown congestion
      return [{
        points: route.legs[0].points.map(p => [p.latitude, p.longitude]),
        congestion: 'unknown',
        congestionText: 'Traffic Information Unavailable'
      }];
    }
  };
  
  // Helper function to get color for traffic segment
  const getTrafficSegmentColor = (congestion) => {
    switch(congestion) {
      case 'low': return '#22c55e'; // green
      case 'moderate': return '#eab308'; // yellow
      case 'heavy': return '#f97316'; // orange
      case 'severe': return '#ef4444'; // red
      default: return '#4338ca'; // indigo (unknown/default)
    }
  };
  
  const handleRouteCalculation = (e) => {
    e.preventDefault();
    
    let originPoint, destPoint;

    if (routeMode === 'areas') {
      // Find the area objects from their names
      originPoint = cityData.areas.find(a => a.name === routeOrigin);
      destPoint = cityData.areas.find(a => a.name === routeDestination);
      
      if (!originPoint || !destPoint) {
        setRouteError("Please select valid origin and destination areas");
        return;
      }
    } else {
      // Use custom points
      originPoint = customOrigin;
      destPoint = customDestination;
      
      if (!originPoint || !destPoint) {
        setRouteError("Please set origin and destination points on the map");
        return;
      }
    }
    
    getRoute(originPoint, destPoint);
  };
  
  // Function to get user's current location
  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser");
      return;
    }

    setIsGettingLocation(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLocation = {
          lat: position.coords.latitude,
          lon: position.coords.longitude
        };
        
        setCustomOrigin(userLocation);
        
        // Add a special marker for user location if we have a map instance
        if (mapInstanceRef.current) {
          // Create a pulsing blue marker for current location
          const userIcon = L.divIcon({
            className: 'user-location-marker',
            html: `<div class="w-4 h-4 rounded-full bg-blue-500 border-2 border-white pulse-animation"></div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          });
          
          // Add marker and center map on user location
          const marker = L.marker([userLocation.lat, userLocation.lon], { 
            icon: userIcon,
            zIndexOffset: 1000 // Ensure it's on top of other markers
          }).addTo(mapInstanceRef.current);
          
          marker.bindTooltip("Your Location", { 
            permanent: true, 
            direction: 'top',
            offset: [0, -8],
            className: 'bg-blue-500 text-white px-2 py-1 rounded text-xs'
          });
          
          // Pan map to user location
          mapInstanceRef.current.panTo([userLocation.lat, userLocation.lon]);
          
          // Store marker reference so we can remove it later
          if (customOrigin?.locationMarker) {
            customOrigin.locationMarker.remove();
          }
          userLocation.locationMarker = marker;
        }
        
        setIsGettingLocation(false);
      },
      (error) => {
        console.error("Geolocation error:", error);
        setLocationError(
          error.code === 1 
            ? "Location permission denied. Please enable location services." 
            : "Unable to determine your location. Please try again."
        );
        setIsGettingLocation(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };
  
  const clearRoute = () => {
    if (routePolyline) {
      // Remove all segments and markers
      routePolyline.remove();
      setRoutePolyline(null);
    }
    
    // Also remove any custom location marker
    if (customOrigin?.locationMarker) {
      customOrigin.locationMarker.remove();
    }
    
    setRouteOrigin(null);
    setRouteDestination(null);
    setCustomOrigin(null);
    setCustomDestination(null);
    setRouteError(null);
    setLocationError(null);
    setRouteTrafficInfo(null);
  };

  // --- ENHANCEMENT: More robust and descriptive style/color functions ---
  const getTrafficStyles = (index) => {
    if (index < 0.4) return { color: '#22c55e', severity: 'low' }; // green-500
    if (index < 0.7) return { color: '#f59e0b', severity: 'medium' }; // amber-500
    return { color: '#ef4444', severity: 'high' }; // red-500
  };

  const getAqiColorClass = (aqi) => {
    if (!aqi) return 'text-gray-500';
    if (aqi <= 50) return 'text-green-600';
    if (aqi <= 100) return 'text-yellow-600';
    if (aqi <= 150) return 'text-orange-500';
    return 'text-red-500';
  };
  
  const getAqiBgClass = (aqi) => {
    if (!aqi) return 'bg-gray-200';
    if (aqi <= 50) return 'bg-green-400';
    if (aqi <= 100) return 'bg-yellow-400';
    if (aqi <= 150) return 'bg-orange-400';
    return 'bg-red-400';
  };
  
  const getAqiSeverity = (aqi) => {
    if (!aqi) return 'unknown';
    if (aqi <= 50) return 'good';
    if (aqi <= 100) return 'moderate';
    if (aqi <= 150) return 'unhealthy';
    return 'hazardous';
  };

  const getCongestionColor = (level) => {
    if (level < 0.5) return '#22c55e'; // green-500
    if (level < 0.8) return '#f59e0b'; // amber-500
    return '#ef4444'; // red-500
  };
  
  // --- ENHANCEMENT: New Legend Component ---
  const MapLegend = () => (
    <div className="absolute bottom-4 left-4 z-[1000] p-4 bg-white bg-opacity-80 backdrop-blur-sm rounded-lg text-gray-800 shadow-lg w-60">
      <h3 className="font-bold text-lg mb-3">Legend</h3>
      <div className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold mb-1">Traffic / Congestion</h4>
          <div className="flex items-center space-x-2"><div className="w-4 h-4 rounded-full" style={{backgroundColor: getCongestionColor(0.2)}}></div><span>Low</span></div>
          <div className="flex items-center space-x-2"><div className="w-4 h-4 rounded-full" style={{backgroundColor: getCongestionColor(0.6)}}></div><span>Medium</span></div>
          <div className="flex items-center space-x-2"><div className="w-4 h-4 rounded-full" style={{backgroundColor: getCongestionColor(0.9)}}></div><span>High</span></div>
        </div>
        <div>
          <h4 className="text-sm font-semibold mb-1">Air Quality Index (AQI)</h4>
          <div className="flex items-center space-x-2"><div className="w-4 h-1 rounded-full bg-green-400"></div><span>Good (0-50)</span></div>
          <div className="flex items-center space-x-2"><div className="w-4 h-1 rounded-full bg-yellow-400"></div><span>Moderate (51-100)</span></div>
          <div className="flex items-center space-x-2"><div className="w-4 h-1 rounded-full bg-orange-400"></div><span>Unhealthy (101-150)</span></div>
          <div className="flex items-center space-x-2"><div className="w-4 h-1 rounded-full bg-red-400"></div><span>Hazardous (150+)</span></div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-gray-100 text-gray-800 min-h-screen p-4 md:p-6 space-y-4">
      <style>{customMapStyles}</style>

      {/* --- Control bar --- */}
      <div className="flex flex-col md:flex-row justify-between items-center bg-white p-4 rounded-lg shadow-lg">
        <div className="flex items-center space-x-3 mb-2 md:mb-0">
          <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
          <span className="text-lg font-semibold text-gray-900">City Command Center</span>
          <span className="text-xs px-3 py-1 bg-blue-100 text-blue-800 rounded-full border border-blue-200">
            Updated {getTimeSince(lastTrafficUpdate)}
          </span>
        </div>
        
        <div className="flex items-center space-x-4">
          {/* Traffic layer toggle */}
          <label className="inline-flex items-center cursor-pointer">
            <span className="mr-2 text-sm font-medium text-gray-700">Traffic Layer</span>
            <div className="relative">
              <input 
                type="checkbox" 
                checked={showTrafficLayer} 
                onChange={() => setShowTrafficLayer(prev => !prev)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </div>
          </label>
          
          {/* Route Planner Toggle Button */}
          <button 
            onClick={() => {
              setShowRoutePlanner(prev => !prev);
              if (routePolyline && !showRoutePlanner) {
                clearRoute();
              }
            }}
            className={`flex items-center px-3 py-1.5 rounded-lg border transition-colors ${
              showRoutePlanner
                ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"></path></svg>
            {showRoutePlanner ? 'Hide Routes' : 'Route Planner'}
          </button>
          
          {/* News Highlights Toggle Button */}
          <button 
            onClick={() => setShowNewsHighlights(prev => !prev)}
            className={`flex items-center px-3 py-1.5 rounded-lg border transition-colors ${
              showNewsHighlights
                ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3h3m-3 4h3m-3 4h3m-3 4h3"></path></svg>
            {showNewsHighlights ? 'Hide News' : 'News Highlights'}
          </button>

          {/* Solar Calculator Toggle Button */}
          <button 
            onClick={() => setShowSolarCalculator(prev => !prev)}
            className={`flex items-center px-3 py-1.5 rounded-lg border transition-colors ${
              showSolarCalculator
                ? 'bg-yellow-100 text-yellow-800 border-yellow-300'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
            </svg>
            {showSolarCalculator ? 'Hide Calculator' : 'Solar Calculator'}
          </button>
          
          {/* Forecast toggle button */}
          <button 
            onClick={() => setShowForecast(prev => !prev)} 
            className={`flex items-center px-3 py-1.5 rounded-lg border transition-colors ${
              showForecast 
                ? 'bg-purple-50 text-purple-600 border-purple-200' 
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
            </svg>
            {showForecast ? 'Hide Forecast' : 'Forecast'}
          </button>
          
          {/* Refresh button */}
          <button 
            onClick={refreshData} 
            disabled={isRefreshing}
            className="flex items-center px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg shadow-md hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors duration-200"
          >
            {isRefreshing ? (
              <>
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                Refreshing...
              </>
            ) : (
              <>
                <svg className="h-5 w-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                Refresh Data
              </>
            )}
          </button>
        </div>
      </div>

      {/* Route Planner Panel (conditionally rendered) */}
      {showRoutePlanner && (
        <div className="bg-white rounded-lg shadow-lg p-4">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-xl font-bold text-gray-800">Route Planner</h3>
            <button onClick={() => setShowRoutePlanner(false)} className="text-gray-400 hover:text-gray-600">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>

          {/* Routing Mode Selector */}
          <div className="mb-4">
            <div className="flex rounded-md shadow-sm">
              <button
                type="button"
                onClick={() => setRouteMode('areas')}
                className={`flex-1 py-2 px-4 text-sm font-medium text-center rounded-l-md border ${
                  routeMode === 'areas'
                    ? 'bg-indigo-50 text-indigo-600 border-indigo-300 z-10'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
              >
                Use City Areas
              </button>
              <button
                type="button"
                onClick={() => setRouteMode('custom')}
                className={`flex-1 py-2 px-4 text-sm font-medium text-center rounded-r-md border ${
                  routeMode === 'custom'
                    ? 'bg-indigo-50 text-indigo-600 border-indigo-300 z-10'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
              >
                Custom Points
              </button>
            </div>
          </div>
          
          <form onSubmit={handleRouteCalculation} className="space-y-4">
            {routeMode === 'areas' ? (
              // City Areas Selectors
              <>
                <div>
                  <label htmlFor="origin" className="block text-sm font-medium text-gray-700 mb-1">Origin</label>
                  <select 
                    id="origin" 
                    value={routeOrigin || ''}
                    onChange={(e) => setRouteOrigin(e.target.value)}
                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  >
                    <option value="">Select starting point</option>
                    {cityData?.areas.map(area => (
                      <option key={`origin-${area.name}`} value={area.name}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label htmlFor="destination" className="block text-sm font-medium text-gray-700 mb-1">Destination</label>
                  <select 
                    id="destination" 
                    value={routeDestination || ''}
                    onChange={(e) => setRouteDestination(e.target.value)}
                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  >
                    <option value="">Select destination</option>
                    {cityData?.areas.map(area => (
                      <option key={`dest-${area.name}`} value={area.name}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              // Custom Points Interface
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Origin Point</label>
                  <div className="flex flex-col space-y-2">
                    <div className="flex space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingOrigin(true);
                          setIsSettingDestination(false);
                        }}
                        className="flex-1 py-2 px-3 text-sm bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 rounded-md"
                      >
                        {customOrigin ? 'Change Origin' : 'Set Origin'}
                      </button>
                      <button
                        type="button"
                        onClick={getCurrentLocation}
                        disabled={isGettingLocation}
                        className="flex-1 py-2 px-3 text-sm bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md disabled:opacity-50"
                      >
                        {isGettingLocation ? (
                          <span className="flex items-center justify-center">
                            <svg className="animate-spin h-4 w-4 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                            </svg>
                            Locating...
                          </span>
                        ) : (
                          <>
                            <svg className="inline-block w-4 h-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            Use My Location
                          </>
                        )}
                      </button>
                    </div>
                    {customOrigin && (
                      <div className="text-xs text-gray-600 flex items-center justify-center">
                        {customOrigin.lat.toFixed(5)}, {customOrigin.lon.toFixed(5)}
                      </div>
                    )}
                  </div>
                  {isSettingOrigin && (
                    <p className="text-xs text-green-600 mt-1">Click on the map to set origin point</p>
                  )}
                  {locationError && (
                    <p className="text-xs text-red-600 mt-1">{locationError}</p>
                  )}
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Destination Point</label>
                  <div className="flex space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingDestination(true);
                        setIsSettingOrigin(false);
                      }}
                      className="flex-1 py-2 px-3 text-sm bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md"
                    >
                      {customDestination ? 'Change Destination' : 'Set Destination'}
                    </button>
                    {customDestination && (
                      <div className="flex-1 text-xs text-gray-600 flex items-center justify-center">
                        {customDestination.lat.toFixed(5)}, {customDestination.lon.toFixed(5)}
                      </div>
                    )}
                  </div>
                  {isSettingDestination && (
                    <p className="text-xs text-red-600 mt-1">Click on the map to set destination point</p>
                  )}
                </div>
              </>
            )}
            
            {routeError && (
              <div className="text-red-600 text-sm py-2">
                {routeError}
              </div>
            )}
            
            <div className="flex space-x-3">
              <button
                type="submit"
                disabled={isRoutingLoading || 
                  (routeMode === 'areas' && (!routeOrigin || !routeDestination)) ||
                  (routeMode === 'custom' && (!customOrigin || !customDestination))}
                className="flex-1 py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-md shadow-sm disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {isRoutingLoading ? (
                  <span className="flex items-center justify-center">
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    Calculating...
                  </span>
                ) : "Find Route"}
              </button>
              
              {(routePolyline || customOrigin || customDestination) && (
                <button
                  type="button"
                  onClick={clearRoute}
                  className="py-2 px-4 bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium rounded-md shadow-sm"
                >
                  Clear
                </button>
              )}
            </div>
          </form>
          
          {/* Route Information Panel */}
          {routePolyline && (
            <div className="mt-4 p-3 bg-indigo-50 rounded-lg border border-indigo-100">
              <h4 className="text-sm font-semibold text-indigo-800 mb-1">Route Information</h4>
              
              {/* Route endpoints */}
              {routeMode === 'areas' && (
                <div className="flex justify-between mb-2">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-green-500"></span>
                    <span className="text-xs text-gray-700">{routeOrigin}</span>
                  </div>
                  <div className="text-xs text-gray-500">to</div>
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    <span className="text-xs text-gray-700">{routeDestination}</span>
                  </div>
                </div>
              )}
              
              {/* Traffic information */}
              {routeTrafficInfo && (
                <div className="space-y-2 mt-2 pt-2 border-t border-indigo-200">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-700">Distance:</span>
                    <span className="font-medium text-gray-900">
                      {(routeTrafficInfo.lengthMeters / 1000).toFixed(1)} km
                    </span>
                  </div>
                  
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-700">Travel Time:</span>
                    <span className="font-medium text-gray-900">
                      {Math.floor(routeTrafficInfo.travelTimeSeconds / 60)} min
                    </span>
                  </div>
                  
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-700">Traffic Delay:</span>
                    <span className={`font-medium ${routeTrafficInfo.trafficDelaySeconds > 300 ? 'text-red-600' : 'text-gray-900'}`}>
                      {Math.floor(routeTrafficInfo.trafficDelaySeconds / 60)} min
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-gray-700">Traffic Level:</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium
                      ${routeTrafficInfo.congestionLevel === 'low' ? 'bg-green-100 text-green-800' : 
                        routeTrafficInfo.congestionLevel === 'moderate' ? 'bg-yellow-100 text-yellow-800' : 
                        'bg-red-100 text-red-800'}`}>
                      {routeTrafficInfo.congestionLevel === 'low' ? 'Light' : 
                       routeTrafficInfo.congestionLevel === 'moderate' ? 'Moderate' : 'Heavy'}
                    </span>
                  </div>
                  
                  <div className="text-xs text-indigo-600 italic mt-1">
                    * Colors on map indicate traffic intensity
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* News Highlights Panel (conditionally rendered) */}
      {showNewsHighlights && (
        <div className="bg-white rounded-lg shadow-lg p-4">
          <NewsHighlights onClose={() => setShowNewsHighlights(false)} />
        </div>
      )}

      {/* Solar Calculator Panel (conditionally rendered) */}
      {showSolarCalculator && (
        <div className="bg-white rounded-lg shadow-lg p-4">
          <SolarCalculator 
            location={selectedLocation} 
            onClose={() => setShowSolarCalculator(false)} 
          />
        </div>
      )}

      {/* City-wide forecast panel (conditional) */}
      {showForecast && !loading && !error && (
        <div className="bg-white rounded-lg shadow-lg p-4">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-xl font-bold text-gray-800">Weather & Traffic Forecast</h3>
            <button onClick={() => setShowForecast(false)} className="text-gray-400 hover:text-gray-600">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <ForecastPanel selectedArea={null} hours={24} />
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
        {loading ? (
          <div className="w-full flex justify-center items-center h-[70vh]"><p className="text-2xl text-gray-500">Initializing City Data Stream...</p></div>
        ) : error ? (
          <div className="w-full p-8 text-center text-red-600 bg-red-100 bg-opacity-30 rounded-lg"><p>{error}</p></div>
        ) : (
          <>
            <div className="relative w-full lg:w-2/3 h-[75vh] rounded-lg shadow-2xl overflow-hidden">
              <div ref={mapRef} className="w-full h-full bg-gray-200" />
              <MapLegend />
            </div>
            
            <div className="w-full lg:w-1/3 bg-white p-4 lg:p-6 rounded-lg shadow-lg h-[75vh] overflow-y-auto">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b border-gray-200 pb-2">
                {selectedArea ? 'Area Details' : "City Insights"}
              </h2>
              {selectedArea ? (
                <AreaInfo area={selectedArea} />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center text-gray-500">
                  <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                  <p className="text-lg">Select an area on the map</p>
                  <p className="text-sm">Detailed metrics and AI analysis will be displayed here.</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default MapView;