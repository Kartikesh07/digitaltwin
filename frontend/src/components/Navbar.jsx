import React, { useState } from "react";
import { Link } from "react-router-dom";
import SolutionPanel from "../components/SolutionPanel";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const SIMULATION_CATEGORIES = [
  { id: "traffic", label: "Traffic Congestion", icon: "🚗" },
  { id: "flood", label: "Flood/Waterlogging", icon: "🌊" },
  { id: "power", label: "Power Outage", icon: "⚡" },
  { id: "waste", label: "Waste Management", icon: "🗑️" },
  { id: "water", label: "Water Supply", icon: "💧" },
  { id: "fire", label: "Fire Emergency", icon: "🔥" },
];

const BANGALORE_AREAS = [
  "Koramangala",
  "Indiranagar",
  "Whitefield",
  "Electronic City",
  "Marathahalli",
  "Jayanagar",
  "Malleshwaram",
  "HSR Layout",
  "BTM Layout",
  "Banashankari",
  "Hebbal",
  "Yelahanka",
  "KR Puram",
  "Silk Board",
  "MG Road",
];

const SimulationPage = () => {
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [scenario, setScenario] = useState(null);
  const [error, setError] = useState(null);
  const [showSolution, setShowSolution] = useState(false);

  const handleSimulate = async () => {
    if (!selectedCategory || !selectedArea) {
      setError("Please select both a category and an area");
      return;
    }

    setLoading(true);
    setError(null);
    setScenario(null);
    setShowSolution(false);

    try {
      const response = await fetch(`${API_BASE_URL}/simulation/scenario`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          category: selectedCategory,
          area: selectedArea,
          customPrompt: customPrompt || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to generate scenario");
      }

      if (data.success) {
        setScenario(data.scenario);
      } else {
        throw new Error(data.error || "Failed to generate scenario");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSelectedCategory("");
    setSelectedArea("");
    setCustomPrompt("");
    setScenario(null);
    setError(null);
    setShowSolution(false);
  };

  const getSeverityColor = (severity) => {
    switch (severity?.toLowerCase()) {
      case "critical":
        return "bg-red-100 text-red-800 border-red-300";
      case "high":
        return "bg-orange-100 text-orange-800 border-orange-300";
      case "medium":
        return "bg-yellow-100 text-yellow-800 border-yellow-300";
      case "low":
        return "bg-green-100 text-green-800 border-green-300";
      default:
        return "bg-gray-100 text-gray-800 border-gray-300";
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            🎮 Urban Scenario Simulator
          </h1>
          <p className="text-gray-600">
            Simulate urban crisis scenarios in Bangalore and get AI-powered solutions
          </p>
        </div>

        {/* Configuration Panel */}
        <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">
            Configure Simulation
          </h2>

          {/* Category Selection */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Select Crisis Category
            </label>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {SIMULATION_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`p-4 rounded-lg border-2 transition-all text-center ${
                    selectedCategory === category.id
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <span className="text-2xl block mb-1">{category.icon}</span>
                  <span className="text-sm font-medium">{category.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Area Selection */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Area
            </label>
            <select
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="w-full md:w-1/2 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Choose an area...</option>
              {BANGALORE_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Prompt */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Additional Context (Optional)
            </label>
            <textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Add specific details like time of day, weather conditions, special events..."
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-24 resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-4">
            <button
              onClick={handleSimulate}
              disabled={loading || !selectedCategory || !selectedArea}
              className={`flex-1 py-3 px-6 rounded-lg font-semibold text-white transition ${
                loading || !selectedCategory || !selectedArea
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {loading ? (
                <span className="flex items-center justify-center">
                  <svg
                    className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Generating Scenario...
                </span>
              ) : (
                "🚀 Run Simulation"
              )}
            </button>
            <button
              onClick={handleReset}
              className="py-3 px-6 rounded-lg font-semibold text-gray-700 bg-gray-200 hover:bg-gray-300 transition"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-100 border border-red-300 text-red-700 p-4 rounded-lg mb-8">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Scenario Results */}
        {scenario && (
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-800">
                  {scenario.scenarioTitle || scenario.title || "Generated Scenario"}
                </h2>
                <div className="flex items-center gap-3 mt-2">
                  <span className="text-gray-500">📍 {scenario.location || scenario.area}</span>
                  <span
                    className={`px-3 py-1 rounded-full text-sm font-medium border ${getSeverityColor(
                      scenario.severity
                    )}`}
                  >
                    {scenario.severity || "Unknown"} Severity
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowSolution(true)}
                className="bg-green-600 text-white py-2 px-6 rounded-lg hover:bg-green-700 transition font-semibold"
              >
                🤖 Get AI Solution
              </button>
            </div>

            {/* Scenario Description */}
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-gray-700 mb-2">
                Scenario Description
              </h3>
              <p className="text-gray-600 leading-relaxed">
                {scenario.scenarioDescription || scenario.description}
              </p>
            </div>

            {/* Affected Population */}
            {scenario.affectedPopulation && (
              <div className="mb-6 bg-orange-50 p-4 rounded-lg">
                <h3 className="text-lg font-semibold text-orange-800 mb-1">
                  👥 Affected Population
                </h3>
                <p className="text-orange-700">{scenario.affectedPopulation}</p>
              </div>
            )}

            {/* Issues List */}
            {scenario.issues && scenario.issues.length > 0 && (
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-700 mb-3">
                  ⚠️ Key Issues Identified
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {scenario.issues.map((issue, index) => (
                    <div
                      key={index}
                      className="bg-gray-50 p-4 rounded-lg border border-gray-200"
                    >
                      <h4 className="font-medium text-gray-800">
                        {issue.title || issue}
                      </h4>
                      {issue.description && (
                        <p className="text-sm text-gray-600 mt-1">
                          {issue.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Metrics */}
            {scenario.metrics && (
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-700 mb-3">
                  📊 Impact Metrics
                </h3>
                <div className="grid gap-4 md:grid-cols-3">
                  {Object.entries(scenario.metrics).map(([key, value]) => (
                    <div
                      key={key}
                      className="bg-blue-50 p-4 rounded-lg text-center"
                    >
                      <p className="text-sm text-blue-600 uppercase tracking-wide">
                        {key.replace(/_/g, " ")}
                      </p>
                      <p className="text-2xl font-bold text-blue-800 mt-1">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timestamp */}
            {scenario.timestamp && (
              <div className="text-sm text-gray-500 text-right">
                Generated at: {new Date(scenario.timestamp).toLocaleString()}
              </div>
            )}
          </div>
        )}

        {/* Solution Modal */}
        {showSolution && scenario && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
            <div className="my-8">
              <SolutionPanel
                scenario={scenario}
                onClose={() => setShowSolution(false)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SimulationPage;