import { useState, useEffect } from 'react';
import PollutantDetails from './PollutantDetails';
import Weather from './Weather';
import ForecastPanel from './ForecastPanel';
import { fetchAreaAnalysis } from '../services/api';
import ReactMarkdown from 'react-markdown';

// --- ENHANCEMENT: SVG Icons for better visual context ---
const LocationIcon = () => <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>;
const TrafficIcon = () => <svg className="w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.125-.504 1.125-1.125V14.25m-17.25 4.5h10.5a2.25 2.25 0 002.25-2.25V6.75a2.25 2.25 0 00-2.25-2.25H6.375a2.25 2.25 0 00-2.25 2.25v10.5a2.25 2.25 0 002.25 2.25z" /></svg>;
const AqiIcon = () => <svg className="w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3.75v16.5M2.25 12h19.5M6.375 6.375l11.25 11.25M6.375 17.625l11.25-11.25" /></svg>;
const AiIcon = () => <svg className="w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.898 20.543L16.5 21.75l-.398-1.207a3.375 3.375 0 00-2.455-2.456L12.75 18l1.207-.398a3.375 3.375 0 002.455-2.456L16.5 14.25l.398 1.207a3.375 3.375 0 002.456 2.456L20.25 18l-1.207.398a3.375 3.375 0 00-2.456 2.456z" /></svg>;

// --- ENHANCEMENT: CSS for the fade-in animation ---
const animationStyle = `
  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .fade-in-panel {
    animation: fadeIn 0.5s ease-out forwards;
  }
`;

function AreaInfo({ area }) {
  const [analysis, setAnalysis] = useState({ loading: true, text: '', error: null });

  useEffect(() => {
    if (area) {
      const getAnalysis = async () => {
        try {
          setAnalysis({ loading: true, text: '', error: null });
          const response = await fetchAreaAnalysis(area);
          setAnalysis({ loading: false, text: response.analysis, error: null });
        } catch (err) {
          setAnalysis({ loading: false, text: '', error: 'Could not load AI analysis.' });
        }
      };
      getAnalysis();
    }
  }, [area]);
  
  // --- Re-themed color functions for light mode ---
  const getProgressBarColor = (value, type) => {
    const thresholds = type === 'traffic' ? [0.4, 0.7] : [50, 100, 150];
    if (type === 'traffic') {
      if (value < thresholds[0]) return 'bg-green-500';
      if (value < thresholds[1]) return 'bg-amber-500';
      return 'bg-red-500';
    }
    // AQI
    if (value < thresholds[0]) return 'bg-green-500';
    if (value < thresholds[1]) return 'bg-yellow-500';
    if (value < thresholds[2]) return 'bg-orange-500';
    return 'bg-red-500';
  };
  
  const getDataSourceBadge = (source) => {
    if (!source) return null;
    const badgeStyles = {
      'tomtom': 'bg-blue-100 text-blue-800 border border-blue-200',
      'waqi': 'bg-green-100 text-green-800 border border-green-200',
      'synthetic': 'bg-slate-200 text-slate-800 border border-slate-300',
      'mixed': 'bg-purple-100 text-purple-800 border border-purple-200'
    };
    return (
      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badgeStyles[source] || 'bg-gray-200'}`}>
        {source.charAt(0).toUpperCase() + source.slice(1)}
      </span>
    );
  };
  
  // --- ENHANCEMENT: A reusable component for metric cards ---
  const MetricCard = ({ icon, title, value, source, progressBarValue, progressBarType }) => {
    const progressWidth = progressBarType === 'traffic'
      ? Math.min(progressBarValue * 100, 100)
      : Math.min((progressBarValue / 200) * 100, 100); // Normalize AQI to a 0-200 scale for viz

    return (
      <div className="bg-slate-100 p-4 rounded-lg">
        <div className="flex justify-between items-center mb-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            {icon}
            <span>{title}</span>
          </div>
          {getDataSourceBadge(source)}
        </div>
        <p className="text-3xl font-bold text-gray-900 mb-3">{value}</p>
        <div className="w-full bg-slate-200 rounded-full h-2.5">
          <div
            className={`h-2.5 rounded-full ${getProgressBarColor(progressBarValue, progressBarType)}`}
            style={{ width: `${progressWidth}%`, transition: 'width 0.5s ease-out' }}
          ></div>
        </div>
      </div>
    );
  };

  return (
    // Add a key to force re-mount and trigger animation on area change
    <div key={area.name} className="space-y-6 fade-in-panel">
      <style>{animationStyle}</style>

      {/* --- Header Section --- */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <LocationIcon />
          <div>
              <h3 className="text-2xl font-bold text-gray-900">{area.name}</h3>
              <p className="text-sm text-slate-500">
                Population: {area.population.toLocaleString()}
              </p>
          </div>
        </div>
      </div>
      
      {/* --- Metrics Section --- */}
      <div className="space-y-4">
        <MetricCard
          icon={<TrafficIcon />}
          title="Traffic Index"
          value={area.traffic_index}
          source={area.data_source}
          progressBarValue={area.traffic_index}
          progressBarType="traffic"
        />

        {area.aqi && (
          <MetricCard
            icon={<AqiIcon />}
            title="Air Quality Index (AQI)"
            value={area.aqi}
            source={area.aqi_data_source}
            progressBarValue={area.aqi}
            progressBarType="aqi"
          />
        )}
      </div>
      
      {/* --- AI Analysis Section --- */}
      <div className="bg-slate-100 p-4 rounded-lg">
        <h4 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <AiIcon />
          <span>AI-Powered Analysis</span>
        </h4>
        {analysis.loading ? (
          <div className="text-center text-sm text-slate-500">
            <div className="inline-block animate-spin h-5 w-5 border-2 border-slate-400 border-t-slate-600 rounded-full mr-2"></div>
            Generating insights...
          </div>
        ) : analysis.error ? (
          <p className="text-sm text-red-600">{analysis.error}</p>
        ) : (
          <div className="prose prose-sm max-w-none text-slate-800">
            <ReactMarkdown>{analysis.text}</ReactMarkdown>
          </div>
        )}
      </div>

      {/* --- Pollutants Section --- */}
      {area.pollutants && (
        <div className="bg-slate-100 p-4 rounded-lg">
           <h4 className="text-sm font-semibold text-slate-700 mb-3">Dominant Pollutants</h4>
           {/* Ensure PollutantDetails is also styled for a light theme */}
           <PollutantDetails pollutants={area.pollutants} />
        </div>
      )}

      {/* --- Weather Section --- */}
      {area.weather && (
        <div className="bg-slate-100 p-4 rounded-lg">
          <h4 className="text-sm font-semibold text-slate-700 mb-3">Weather</h4>
          <Weather weatherData={area.weather} />
        </div>
      )}
      
      {/* --- Footer Info --- */}
      <div className="pt-2 text-center text-xs text-slate-500">
        <p>Coordinates: {area.lat.toFixed(4)}, {area.lon.toFixed(4)}</p>
         {area.aqi_station && (
            <p className="mt-1">AQI Station: {area.aqi_station}</p>
          )}
      </div>
    </div>
  );
}

export default AreaInfo;