import { useState, useEffect } from 'react';

/**
 * Solar Potential Calculator Component
 * Allows users to estimate solar power potential based on location and area
 */
function SolarCalculator({ location, onClose }) {
  const [loading, setLoading] = useState(true);
  const [roofSize, setRoofSize] = useState(100); // Default 100 sq meters
  const [results, setResults] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [efficiency, setEfficiency] = useState(20); // Default 20% panel efficiency

  useEffect(() => {
    if (location) {
      calculateSolarPotential();
    } else {
      setLoading(false);
      setResults(null);
    }
  }, [location, roofSize, efficiency]);

  const calculateSolarPotential = () => {
    setLoading(true);
    
    // Simulate API calculation with a timer
    setTimeout(() => {
      // Solar calculation based on Bengaluru's average solar radiation of 5.5 kWh/m²/day
      const avgSolarRadiation = 5.5; // kWh/m²/day for Bengaluru
      
      // Factor in location-specific adjustments (could be refined with actual API data)
      const locationFactor = 0.8 + (Math.random() * 0.4); // Random factor between 0.8 and 1.2
      
      // Factor in efficiency of solar panels
      const efficiencyDecimal = efficiency / 100;
      
      // Calculate daily production: area × radiation × efficiency × location factor
      const dailyProduction = roofSize * avgSolarRadiation * efficiencyDecimal * locationFactor;
      
      // Annual production in kWh
      const annualProduction = dailyProduction * 365;
      
      // Cost savings (assuming ₹7 per kWh)
      const costSavingsAnnual = annualProduction * 7;
      
      // Carbon offset (0.82 kg CO2 per kWh in India)
      const carbonOffsetKg = annualProduction * 0.82;
      
      // System size in kW (approximate - 1kW system needs about 10 sq meters)
      const systemSizeKW = roofSize / 10 * efficiencyDecimal;
      
      // Installation cost (₹60,000 per kW is average in India)
      const installationCost = systemSizeKW * 60000;
      
      // Payback period in years
      const paybackPeriod = installationCost / costSavingsAnnual;
      
      // Trees equivalent (1 tree absorbs about 22 kg CO2 per year)
      const treesEquivalent = Math.round(carbonOffsetKg / 22);
      
      setResults({
        systemSizeKW: systemSizeKW.toFixed(1),
        dailyProduction: dailyProduction.toFixed(1),
        annualProduction: annualProduction.toFixed(0),
        installationCost: installationCost.toFixed(0),
        costSavingsAnnual: costSavingsAnnual.toFixed(0),
        paybackPeriod: paybackPeriod.toFixed(1),
        carbonOffsetKg: carbonOffsetKg.toFixed(0),
        treesEquivalent: treesEquivalent
      });
      
      setLoading(false);
    }, 800);
  };

  if (!location) {
    return (
      <div className="text-center p-8 bg-yellow-50 rounded-lg">
        <svg className="mx-auto h-12 w-12 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <h3 className="mt-2 text-lg font-medium text-gray-900">Select a Location</h3>
        <p className="mt-1 text-sm text-gray-500">Right-click anywhere on the map to calculate solar potential for that location.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg flex flex-col h-full">
      {/* Header */}
      <div className="p-4 flex justify-between items-center border-b border-gray-200">
        <div className="flex items-center">
          <svg className="w-6 h-6 mr-2 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
          </svg>
          <div>
            <h3 className="font-bold text-lg text-gray-800">Solar Potential Calculator</h3>
            <p className="text-sm text-gray-500">
              Results for location:{" "}
              <span className="font-semibold">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </span>
            </p>
          </div>
        </div>
        <button 
          onClick={onClose} 
          className="text-gray-400 hover:text-gray-600 focus:outline-none"
          aria-label="Close"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      
      {/* Main content */}
      <div className="p-6 flex-grow">
        <div className="space-y-6">
          {/* Roof size slider */}
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Roof/Available Area
            </label>
            <input
              type="range"
              min="10"
              max="500"
              value={roofSize}
              onChange={(e) => setRoofSize(Number(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-yellow-500"
            />
            <div className="flex justify-between text-sm text-gray-600 mt-1">
              <span>10 m²</span>
              <span className="font-medium">{roofSize} m²</span>
              <span>500 m²</span>
            </div>
          </div>
          
          {/* Advanced options toggle */}
          <div>
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-sm text-gray-600 hover:text-gray-900 flex items-center"
            >
              {showAdvanced ? "Hide" : "Show"} advanced options
              <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={
                  showAdvanced ? "M19 9l-7 7-7-7" : "M9 5l7 7-7 7"
                } />
              </svg>
            </button>
            
            {/* Advanced options panel (conditionally rendered) */}
            {showAdvanced && (
              <div className="mt-3 bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Solar Panel Efficiency (%)
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="15"
                    max="25"
                    value={efficiency}
                    onChange={(e) => setEfficiency(Number(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-yellow-500"
                  />
                  <span className="ml-3 w-10 text-center text-sm font-medium">{efficiency}%</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Standard panels range from 15% to 22% efficiency
                </p>
              </div>
            )}
          </div>
        </div>
        
        {/* Loading state */}
        {loading ? (
          <div className="py-12 text-center">
            <div className="inline-block animate-spin h-12 w-12 border-4 border-yellow-400 border-t-yellow-600 rounded-full"></div>
            <p className="mt-3 text-lg text-gray-600">Calculating solar potential...</p>
          </div>
        ) : results ? (
          <div className="space-y-8 mt-8">
            {/* System specs */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-yellow-50 p-4 rounded-lg text-center">
                <svg className="mx-auto h-7 w-7 text-yellow-600 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <div className="text-2xl font-bold text-gray-900">{results.systemSizeKW} kW</div>
                <p className="text-sm text-gray-600">System Size</p>
              </div>
              <div className="bg-yellow-50 p-4 rounded-lg text-center">
                <svg className="mx-auto h-7 w-7 text-yellow-600 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                <div className="text-2xl font-bold text-gray-900">{results.dailyProduction} kWh</div>
                <p className="text-sm text-gray-600">Daily Production</p>
              </div>
            </div>
            
            {/* Financial impact */}
            <div className="bg-white border border-gray-200 p-4 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-3 flex items-center">
                <svg className="w-5 h-5 mr-2 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8.433 7.418c.155-.103.346-.196.567-.267v1.698a2.305 2.305 0 01-.567-.267C8.07 8.34 8 8.114 8 8c0-.114.07-.34.433-.582zM11 12.849v-1.698c.22.071.412.164.567.267.364.243.433.468.433.582 0 .114-.07.34-.433.582a2.305 2.305 0 01-.567.267z"></path>
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-13a1 1 0 10-2 0v.092a4.535 4.535 0 00-1.676.662C6.602 6.234 6 7.009 6 8c0 .99.602 1.765 1.324 2.246.48.32 1.054.545 1.676.662v1.941c-.391-.127-.68-.317-.843-.504a1 1 0 10-1.51 1.31c.562.649 1.413 1.076 2.353 1.253V15a1 1 0 102 0v-.092a4.535 4.535 0 001.676-.662C13.398 13.766 14 12.991 14 12c0-.99-.602-1.765-1.324-2.246A4.535 4.535 0 0011 9.092V7.151c.391.127.68.317.843.504a1 1 0 101.511-1.31c-.563-.649-1.413-1.076-2.354-1.253V5z" clipRule="evenodd"></path>
                </svg>
                Financial Impact
              </h4>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Installation Cost</span>
                  <span className="font-semibold">₹{parseInt(results.installationCost).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Annual Savings</span>
                  <span className="font-semibold text-green-600">₹{parseInt(results.costSavingsAnnual).toLocaleString()}/year</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Payback Period</span>
                  <span className="font-semibold">{results.paybackPeriod} years</span>
                </div>
              </div>
            </div>
            
            {/* Environmental impact */}
            <div className="bg-green-50 p-4 rounded-lg border border-green-100">
              <h4 className="font-medium text-gray-900 mb-3 flex items-center">
                <svg className="w-5 h-5 mr-2 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.083 9h1.946c.089-1.546.383-2.97.837-4.118A6.004 6.004 0 004.083 9zM10 2a8 8 0 100 16 8 8 0 000-16zm0 2c-.076 0-.232.032-.465.262-.238.234-.497.623-.737 1.182-.389.907-.673 2.142-.766 3.556h3.936c-.093-1.414-.377-2.649-.766-3.556-.24-.56-.5-.948-.737-1.182C10.232 4.032 10.076 4 10 4zm3.971 5c-.089-1.546-.383-2.97-.837-4.118A6.004 6.004 0 0115.917 9h-1.946zm-2.003 2H8.032c.093 1.414.377 2.649.766 3.556.24.56.5.948.737 1.182.233.23.389.262.465.262.076 0 .232-.032.465-.262.238-.234.498-.623.737-1.182.389-.907.673-2.142.766-3.556zm1.166 4.118c.454-1.147.748-2.572.837-4.118h1.946a6.004 6.004 0 01-2.783 4.118zm-6.268 0C6.412 13.97 6.118 12.546 6.03 11H4.083a6.004 6.004 0 002.783 4.118z" clipRule="evenodd"></path>
                </svg>
                Environmental Impact
              </h4>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-gray-600 text-sm">Annual CO₂ Reduction</span>
                  <span className="font-semibold">{parseInt(results.carbonOffsetKg).toLocaleString()} kg</span>
                </div>
                <div className="flex items-center justify-center py-3">
                  <div className="flex flex-wrap justify-center">
                    {[...Array(Math.min(results.treesEquivalent, 15))].map((_, i) => (
                      <svg 
                        key={i} 
                        className="text-green-500 mx-0.5 my-0.5" 
                        style={{ 
                          height: `${Math.max(20, Math.min(28, 20 + i * 0.5))}px`,
                          width: `${Math.max(20, Math.min(28, 20 + i * 0.5))}px`,
                          opacity: Math.max(0.7, Math.min(1, 0.7 + i * 0.02)) 
                        }}
                        viewBox="0 0 24 24"
                        fill="currentColor"
                      >
                        <path d="M12.963 2.286a.75.75 0 00-1.071-.136 9.742 9.742 0 00-3.539 6.177A7.547 7.547 0 016.648 6.61a.75.75 0 00-1.152-.082A9 9 0 1015.68 4.534a7.46 7.46 0 01-2.717-2.248zM15.75 14.25a3.75 3.75 0 11-7.313-1.172c.628.465 1.35.81 2.133 1a5.99 5.99 0 011.925-3.545 3.75 3.75 0 013.255 3.717z" />
                      </svg>
                    ))}
                  </div>
                </div>
                <p className="text-center text-sm text-gray-700">
                  Equivalent to planting <span className="font-bold">{results.treesEquivalent}</span> trees per year
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      
      {/* Footer */}
      <div className="bg-gray-50 p-3 text-center border-t border-gray-100 mt-auto">
        <a href="#" className="text-sm text-blue-600 hover:text-blue-800 font-medium">
          Get in touch with solar installers in your area for a detailed assessment
        </a>
      </div>
    </div>
  );
}

export default SolarCalculator;
