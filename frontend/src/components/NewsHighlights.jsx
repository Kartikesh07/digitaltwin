import { useState, useEffect } from 'react';
import { fetchNewsHighlights } from '../services/api';

const NewsHighlights = ({ onClose }) => {
  const [highlights, setHighlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const getHighlights = async () => {
      try {
        setLoading(true);
        const data = await fetchNewsHighlights();
        setHighlights(data);
      } catch (err) {
        setError('Could not load news highlights.');
        console.error('Error fetching news highlights:', err);
      } finally {
        setLoading(false);
      }
    };
    getHighlights();
  }, []);

  const getCategoryStyle = (category) => {
    const styles = {
      'Civic Issues': 'bg-red-100 text-red-800',
      'Infrastructure': 'bg-blue-100 text-blue-800',
      'Environment': 'bg-green-100 text-green-800',
      'Public Transport': 'bg-orange-100 text-orange-800',
      'Public Safety': 'bg-yellow-100 text-yellow-800',
      'Policy & Governance': 'bg-gray-200 text-gray-800',
      'Community & Events': 'bg-purple-100 text-purple-800',
      'General News': 'bg-slate-100 text-slate-800'
    };
    return styles[category] || styles['General News'];
  };

  if (loading) {
    return (
      <div className="text-center p-8">
        <div className="inline-block animate-spin h-8 w-8 border-4 border-slate-300 border-t-slate-600 rounded-full"></div>
        <p className="mt-3 text-slate-500">Fetching daily highlights...</p>
      </div>
    );
  }

  if (error) {
    return <p className="text-center text-red-600 p-8">{error}</p>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-xl font-bold text-gray-800">Today's City Highlights</h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      {highlights.length === 0 ? (
        <div className="text-center p-8">
          <p className="text-slate-500">No major city news highlights found for today.</p>
        </div>
      ) : (
        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
          {highlights.map((item, index) => (
            <a
              key={index}
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="block p-4 bg-white border border-slate-200 rounded-lg hover:shadow-md hover:border-blue-400 transition-all duration-200"
            >
              <div className="flex justify-between items-start mb-2">
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${getCategoryStyle(item.category)}`}>
                  {item.category}
                </span>
                {item.source && (
                  <span className="text-xs text-gray-500 italic">
                    {item.source}
                  </span>
                )}
              </div>
              <h4 className="font-bold text-slate-800 mb-1">{item.headline}</h4>
              <p className="text-sm text-slate-600">{item.summary}</p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

export default NewsHighlights;
