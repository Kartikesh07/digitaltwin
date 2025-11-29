// Initialize variables
let map;
let cityData;
let markers = [];
let polylines = [];

// Wait for DOM to load
document.addEventListener('DOMContentLoaded', function() {
    // Check which page we're on
    const isMapPage = document.getElementById('city-map');
    const isSimulationPage = document.getElementById('simulation-map');
    
    // Initialize map on appropriate page
    if (isMapPage) {
        initializeMap('city-map');
        fetchCityData();
    } else if (isSimulationPage) {
        initializeMap('simulation-map');
        fetchCityData();
        setupSimulationListeners();
    }
});

function initializeMap(elementId) {
    // Create map centered on Bengaluru
    map = L.map(elementId).setView([12.9716, 77.5946], 12);
    
    // Add OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
}

function fetchCityData() {
    // Fetch city data from API
    fetch('/api/city_data')
        .then(response => response.json())
        .then(data => {
            cityData = data;
            displayCityData(data);
        })
        .catch(error => console.error('Error fetching city data:', error));
}

function displayCityData(data) {
    // Clear any existing markers and polylines
    clearMapElements();
    
    // Add markers for areas
    data.areas.forEach(area => {
        const trafficColor = getTrafficColor(area.traffic_index);
        const marker = L.circleMarker([area.lat, area.lon], {
            radius: 10,
            fillColor: trafficColor,
            color: '#000',
            weight: 1,
            opacity: 1,
            fillOpacity: 0.8
        }).addTo(map);
        
        // Create popup content
        let popupContent = `
            <div class="area-marker">
                <h3>${area.name}</h3>
                <p>Population: ${area.population.toLocaleString()}</p>
                <p>Traffic Index: ${area.traffic_index}</p>
        `;
        
        // Add AQI if it exists
        if (area.aqi) {
            const aqiClass = getAqiClass(area.aqi);
            popupContent += `<p>Air Quality Index: <span class="${aqiClass}">${area.aqi}</span></p>`;
        }
        
        popupContent += `</div>`;
        
        marker.bindPopup(popupContent);
        marker.on('click', function() {
            displayAreaInfo(area);
        });
        
        markers.push(marker);
    });
    
    // Draw roads between areas
    data.roads.forEach(road => {
        const startArea = data.areas.find(a => a.name === road.start);
        const endArea = data.areas.find(a => a.name === road.end);
        
        if (startArea && endArea) {
            const congestionLevel = road.current_load / road.capacity;
            const color = getCongestionColor(congestionLevel);
            const width = 3 + (congestionLevel * 5); // Width based on congestion
            
            const polyline = L.polyline([
                [startArea.lat, startArea.lon],
                [endArea.lat, endArea.lon]
            ], {
                color: color,
                weight: width,
                opacity: 0.7
            }).addTo(map);
            
            polyline.bindPopup(`
                <div>
                    <h3>${road.start} to ${road.end}</h3>
                    <p>Capacity: ${road.capacity} vehicles</p>
                    <p>Current Load: ${road.current_load} vehicles</p>
                    <p>Congestion: ${Math.round(congestionLevel * 100)}%</p>
                </div>
            `);
            
            polylines.push(polyline);
        }
    });
}

function clearMapElements() {
    // Clear markers
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
    
    // Clear polylines
    polylines.forEach(line => map.removeLayer(line));
    polylines = [];
}

function getTrafficColor(index) {
    if (index < 0.4) return 'green';
    if (index < 0.7) return 'orange';
    return 'red';
}

function getCongestionColor(level) {
    if (level < 0.5) return 'green';
    if (level < 0.8) return 'orange';
    return 'red';
}

function getAqiClass(aqi) {
    if (aqi < 50) return 'aqi-good';
    if (aqi < 100) return 'aqi-moderate';
    if (aqi < 150) return 'aqi-unhealthy';
    return 'aqi-hazardous';
}

function displayAreaInfo(area) {
    const infoPanel = document.getElementById('selected-area-info');
    if (!infoPanel) return;
    
    let content = `
        <h3>${area.name}</h3>
        <p><strong>Population:</strong> ${area.population.toLocaleString()}</p>
        <p><strong>Traffic Index:</strong> ${area.traffic_index}</p>
    `;
    
    if (area.aqi) {
        content += `<p><strong>Air Quality Index:</strong> ${area.aqi}</p>`;
    }
    
    infoPanel.innerHTML = content;
}

function setupSimulationListeners() {
    // Add listeners for traffic simulation form
    const trafficForm = document.getElementById('traffic-sim-form');
    const trafficIntensity = document.getElementById('traffic-intensity');
    const trafficIntensityValue = document.getElementById('traffic-intensity-value');
    
    if (trafficForm && trafficIntensity && trafficIntensityValue) {
        trafficIntensity.addEventListener('input', function() {
            trafficIntensityValue.textContent = this.value;
        });
        
        trafficForm.addEventListener('submit', function(e) {
            e.preventDefault();
            const duration = document.getElementById('traffic-duration').value;
            const intensity = document.getElementById('traffic-intensity').value;
            
            runTrafficSimulation(duration, intensity);
        });
    }
    
    // Add listeners for pollution simulation form
    const pollutionForm = document.getElementById('pollution-sim-form');
    const emissionFactor = document.getElementById('emission-factor');
    const emissionFactorValue = document.getElementById('emission-factor-value');
    
    if (pollutionForm && emissionFactor && emissionFactorValue) {
        emissionFactor.addEventListener('input', function() {
            emissionFactorValue.textContent = this.value;
        });
        
        pollutionForm.addEventListener('submit', function(e) {
            e.preventDefault();
            const duration = document.getElementById('pollution-duration').value;
            const factor = document.getElementById('emission-factor').value;
            
            runPollutionSimulation(duration, factor);
        });
    }
}

function runTrafficSimulation(duration, intensity) {
    fetch('/api/run_traffic_simulation', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            duration: parseFloat(duration),
            intensity: parseFloat(intensity)
        })
    })
    .then(response => response.json())
    .then(data => {
        cityData = data;
        displayCityData(data);
        displaySimulationResults('Traffic simulation complete', data);
    })
    .catch(error => console.error('Error running traffic simulation:', error));
}

function runPollutionSimulation(duration, emissionFactor) {
    fetch('/api/run_pollution_simulation', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            duration: parseFloat(duration),
            emission_factor: parseFloat(emissionFactor)
        })
    })
    .then(response => response.json())
    .then(data => {
        cityData = data;
        displayCityData(data);
        displaySimulationResults('Pollution simulation complete', data);
    })
    .catch(error => console.error('Error running pollution simulation:', error));
}

function displaySimulationResults(title, data) {
    const resultsDiv = document.getElementById('sim-results');
    if (!resultsDiv) return;
    
    let content = `<h4>${title}</h4><ul>`;
    
    // Display area results
    data.areas.forEach(area => {
        content += `<li><strong>${area.name}:</strong> Traffic Index: ${area.traffic_index}`;
        if (area.aqi) {
            content += `, AQI: ${area.aqi}`;
        }
        content += `</li>`;
    });
    
    content += `</ul>`;
    resultsDiv.innerHTML = content;
}
