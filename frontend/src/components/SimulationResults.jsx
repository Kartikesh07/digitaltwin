import React from 'react';

/**
 * Component for displaying simulation results in a user-friendly format
 * Used in both the Chatbot and SimulationView components
 */
function SimulationResults({ simulationData }) {
  if (!simulationData) {
    return null;
  }

  const { params, summary } = simulationData;

  if (!params) {
    return (
      <div className="bg-gray-100 p-3 rounded-lg">
        <p className="text-sm text-gray-600">No simulation parameters available</p>
      </div>
    );
  }

  return (
    <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
      <div className="text-sm font-semibold text-blue-700 mb-3">Simulation Results</div>
      
      {/* Simulation Parameters */}
      <div className="grid grid-cols-3 gap-2 mb-3 text-sm">
        <div>
          <span className="text-gray-500">Type:</span>
          <div className="font-medium capitalize">{params.type}</div>
        </div>
        <div>
          <span className="text-gray-500">Duration:</span>
          <div className="font-medium">{params.duration}h</div>
        </div>
        <div>
          <span className="text-gray-500">Intensity:</span>
          <div className="font-medium">{params.intensity}x</div>
        </div>
      </div>
      
      {/* Simulation Summary */}
      {summary && (
        <div className="text-sm text-gray-700 whitespace-pre-line">
          {summary}
        </div>
      )}
    </div>
  );
}

export default SimulationResults;
