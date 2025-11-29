import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';

// Component Imports
import MapView from './components/MapView';
import SimulationView from './components/SimulationView';
import DisasterAlerts from './components/DisasterAlerts';
import Chatbot from './components/Chatbot';
import SolarCalculator from './components/SolarCalculator'; // Add this import

// --- ENHANCEMENT: SVG Icons for Navigation ---
// For a real app, you might use a library like 'react-icons'
const MapIcon = () => (
  <svg className="w-6 h-6 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13v-6m0-6V5m0 2l5.447 2.724A1 1 0 0115 11.618v1.764a1 1 0 00.553.894L21 16m-6-9v6m0 0l-5.447 2.724A1 1 0 019 16.382V11m6-2V5.618a1 1 0 00-1.447-.894L15 7"></path></svg>
);

const SimulationIcon = () => (
  <svg className="w-6 h-6 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2 1m0 0l-2-1m2 1v2.5M3 12v-1.5M4.5 15l-1.5-1m1.5 1l-1.5 1M19.5 15l1.5-1m-1.5 1l1.5 1M12 9.5a2.5 2.5 0 010 5 2.5 2.5 0 010-5zM12 3v1.5M12 19.5V21"></path></svg>
);

const AlertIcon = () => (
  <svg className="w-6 h-6 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
);

const CityIcon = () => (
    <svg className="w-10 h-10 text-sky-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 21v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21m0 0h4.5V3.545M12.75 21h7.5V10.75M2.25 21h1.5m18 0h-18M2.25 9l4.5-1.636M18.75 3l-1.5.545m0 6.205l3 1m-3-1l-1.5-1m1.5 1v5.5" />
    </svg>
);

// AppContent component wrapped with router
function AppContent() {
  return (
    <Router>
      <div className="flex flex-col min-h-screen bg-gray-100 text-gray-900">
        <header className="bg-slate-800 text-white p-4">
          <div className="container mx-auto">
            <div className="flex justify-between items-center">
              <h1 className="text-2xl font-bold mb-0">Bengaluru City Digital Twin</h1>
            </div>
            <nav className="mt-2">
              <ul className="flex space-x-4">
                <li>
                  <Link to="/" className="px-3 py-2 hover:bg-opacity-30 hover:bg-gray-700 rounded-md flex items-center">
                    <MapIcon /> Map View
                  </Link>
                </li>
                <li>
                  <Link to="/simulation" className="px-3 py-2 hover:bg-opacity-30 hover:bg-gray-700 rounded-md flex items-center">
                    <SimulationIcon /> Simulations
                  </Link>
                </li>
                <li>
                  <Link to="/alerts" className="px-3 py-2 hover:bg-opacity-30 hover:bg-gray-700 rounded-md flex items-center">
                    <AlertIcon /> Disaster Alerts
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </header>
        
        <main className="container mx-auto flex-grow p-4">
          <Routes>
            <Route path="/" element={<MapView />} />
            <Route path="/simulation" element={<SimulationView />} />
            <Route path="/alerts" element={<DisasterAlertsView />} />
          </Routes>
        </main>
        
        <Chatbot />
        
        <footer className="bg-slate-800 text-white p-4 text-center">
          <p>Bengaluru Digital Twin - Simple Simulation Model</p>
        </footer>
      </div>
    </Router>
  );
}

function DisasterAlertsView() {
  return (
    <div className="bg-gray-100 text-gray-800 min-h-screen p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Disaster Alerts</h1>
        <p className="text-slate-600">
          Real-time alerts and emergencies affecting Bengaluru city
        </p>
      </header>
      
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <DisasterAlerts />
        </div>
        
        <div className="lg:col-span-4">
          <div className="bg-white rounded-lg shadow-lg p-4">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Emergency Contacts</h2>
            
            <div className="space-y-3">
              <div className="p-3 bg-red-50 rounded-lg border border-red-200">
                <div className="font-bold text-red-700">Emergency Services</div>
                <div className="text-lg font-mono text-red-700">112</div>
              </div>
              
              <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                <div className="font-bold text-blue-700">Police</div>
                <div className="text-lg font-mono text-blue-700">100</div>
              </div>
              
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                <div className="font-bold text-amber-700">Fire & Rescue</div>
                <div className="text-lg font-mono text-amber-700">101</div>
              </div>
              
              <div className="p-3 bg-green-50 rounded-lg border border-green-200">
                <div className="font-bold text-green-700">Ambulance</div>
                <div className="text-lg font-mono text-green-700">108</div>
              </div>
              
              <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                <div className="font-bold text-purple-700">Disaster Management</div>
                <div className="text-lg font-mono text-purple-700">1077</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <AppContent />
  )
}

export default App;