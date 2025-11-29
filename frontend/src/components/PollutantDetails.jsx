import React from 'react';

function PollutantDetails({ pollutants }) {
  if (!pollutants) {
    return null;
  }

  // --- ENHANCEMENT: Added max values for creating proportional meter bars ---
  const pollutantInfo = {
    pm25: { name: 'PM2.5', description: 'Fine particulate matter that can penetrate deep into lungs', max: 200 },
    pm10: { name: 'PM10', description: 'Inhalable particles that can affect the respiratory system', max: 400 },
    o3: { name: 'Ozone', description: 'Ground-level ozone that can trigger asthma and lung damage', max: 250 },
    no2: { name: 'Nitrogen Dioxide', description: 'Can cause inflammation of airways', max: 700 },
    so2: { name: 'Sulfur Dioxide', description: 'Can harm the respiratory system', max: 400 },
    co: { name: 'Carbon Monoxide', description: 'Reduces oxygen delivery to organs', max: 20 }
  };

  // --- ENHANCEMENT: Re-themed colors for dark mode and added text color for contrast ---
  const getPollutantStyling = (code, value) => {
    const info = pollutantInfo[code];
    if (!info || value === undefined) return { level: 'Unknown', color: 'bg-slate-500', textColor: 'text-white' };

    // Thresholds can be expanded here if needed, but for styling we can simplify
    const percentage = (value / info.max) * 100;
    
    if (percentage < 25) return { level: 'Good', color: 'bg-green-500', textColor: 'text-black' };
    if (percentage < 50) return { level: 'Moderate', color: 'bg-yellow-400', textColor: 'text-black' };
    if (percentage < 75) return { level: 'Unhealthy', color: 'bg-orange-500', textColor: 'text-black' };
    return { level: 'Hazardous', color: 'bg-red-600', textColor: 'text-white' };
  };

  // --- ENHANCEMENT: Meter bar component for visualization ---
  const PollutantMeter = ({ code, value }) => {
    const info = pollutantInfo[code];
    if (!info) return null;

    const { color } = getPollutantStyling(code, value);
    const widthPercentage = Math.min((value / info.max) * 100, 100);

    return (
      <div className="w-full bg-slate-200 rounded-full h-1.5" title={`${widthPercentage.toFixed(0)}% of hazardous threshold`}>
        <div 
          className={`h-1.5 rounded-full ${color}`} 
          style={{ width: `${widthPercentage}%`, transition: 'width 0.3s ease-in-out' }}
        ></div>
      </div>
    );
  };
  
  const dominantCode = pollutants.dominant;

  return (
    <div className="space-y-4">
      {/* --- ENHANCEMENT: Prominent card for the DOMINANT pollutant --- */}
      {dominantCode && pollutants[dominantCode] && (() => {
        const dominantPollutant = pollutants[dominantCode];
        const { level, color, textColor } = getPollutantStyling(dominantCode, dominantPollutant.value);
        const dominantName = pollutantInfo[dominantCode]?.name || dominantCode;

        return (
          <div className={`p-3 rounded-lg bg-slate-200/50 border-l-4 ${color.replace('bg-', 'border-')}`}>
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-500" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" /></svg>
                <span className="text-sm font-bold text-gray-800">Dominant: {dominantName}</span>
              </div>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${color} ${textColor}`}>{level}</span>
            </div>
            <div className="text-center my-2">
              <span className="text-3xl font-bold text-gray-900">{dominantPollutant.value}</span>
              <span className="text-slate-500 ml-1">{dominantPollutant.unit}</span>
            </div>
            <PollutantMeter code={dominantCode} value={dominantPollutant.value} />
          </div>
        );
      })()}

      {/* --- ENHANCEMENT: Cleaner list for ALL other pollutants --- */}
      <div className="space-y-3 pt-2">
        {['pm25', 'pm10', 'o3', 'no2', 'so2', 'co'].map(code => {
          // Do not render the dominant pollutant again in this list
          if (!pollutants[code] || code === dominantCode) return null;
          
          const pollutant = pollutants[code];
          const info = pollutantInfo[code];

          return (
            <div key={code} title={info?.description} className="group">
              <div className="flex justify-between items-center text-sm mb-1">
                <span className="font-semibold text-slate-700 group-hover:text-black transition-colors">{info?.name || code}</span>
                <div>
                  <span className="font-bold text-gray-900">{pollutant.value}</span>
                  <span className="text-xs text-slate-500 ml-1">{pollutant.unit}</span>
                </div>
              </div>
              <PollutantMeter code={code} value={pollutant.value} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default PollutantDetails;