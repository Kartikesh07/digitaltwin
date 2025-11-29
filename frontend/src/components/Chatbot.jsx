import { useState, useRef, useEffect } from 'react';
import { sendChatMessage } from '../services/api';
import SimulationResults from './SimulationResults';

// Add this new function to simulate AI-based department categorization
const categorizeDepartment = async (description, imageDataUrl) => {
  // In a real implementation, this would call Gemini API with the description and image
  // For demo purposes, we'll use a simple keyword-based approach with a simulated delay
  
  // Require both description and image to proceed
  if (!description || !imageDataUrl) {
    throw new Error("Both description and image are required for AI categorization");
  }
  
  // Simulate API call delay
  await new Promise(resolve => setTimeout(resolve, 800));

  const descriptionLower = description.toLowerCase();
  
  // Simple keyword-based classification
  if (descriptionLower.includes('garbage') || descriptionLower.includes('waste') || 
      descriptionLower.includes('trash') || descriptionLower.includes('dump')) {
    return 'Waste Management';
  } else if (descriptionLower.includes('road') || descriptionLower.includes('pothole') || 
             descriptionLower.includes('pavement') || descriptionLower.includes('street')) {
    return 'Road Maintenance';
  } else if (descriptionLower.includes('water') || descriptionLower.includes('pipe') || 
             descriptionLower.includes('leak') || descriptionLower.includes('supply')) {
    return 'Water Supply';
  } else if (descriptionLower.includes('street light') || descriptionLower.includes('lamp') || 
             descriptionLower.includes('lighting')) {
    return 'Street Lighting';
  } else if (descriptionLower.includes('sewage') || descriptionLower.includes('drain') || 
             descriptionLower.includes('gutter')) {
    return 'Sewage';
  } else if (descriptionLower.includes('park') || descriptionLower.includes('garden') || 
             descriptionLower.includes('playground')) {
    return 'Parks & Recreation';
  } else if (descriptionLower.includes('health') || descriptionLower.includes('disease') || 
             descriptionLower.includes('mosquito')) {
    return 'Public Health';
  } else if (descriptionLower.includes('building') || descriptionLower.includes('construction') || 
             descriptionLower.includes('violation')) {
    return 'Building Violations';
  } else if (descriptionLower.includes('traffic') || descriptionLower.includes('signal') || 
             descriptionLower.includes('congestion')) {
    return 'Traffic Issues';
  }
  
  return 'Other'; // Default fallback
};

function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState('chat'); // 'chat', 'scenarios', or 'complaint'
  const [simulationHistory, setSimulationHistory] = useState([]);
  
  // New state for complaint form
  const [complaintData, setComplaintData] = useState({
    description: '',
    location: '',
    coordinates: {
      latitude: '',
      longitude: ''
    },
    department: '',
    image: null
  });
  const [imagePreview, setImagePreview] = useState('');
  const [submitStatus, setSubmitStatus] = useState(null);
  const [complaintHistory, setComplaintHistory] = useState([]);
  const [viewMode, setViewMode] = useState('new'); // 'new' or 'history'
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  // Departments for the dropdown
  const departments = [
    'Waste Management',
    'Road Maintenance',
    'Water Supply',
    'Street Lighting',
    'Sewage',
    'Parks & Recreation',
    'Public Health',
    'Building Violations',
    'Traffic Issues',
    'Other'
  ];

  // Scroll to bottom of chat whenever messages change
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // Load complaints from localStorage on component mount
  useEffect(() => {
    const savedComplaints = localStorage.getItem('complaints');
    if (savedComplaints) {
      try {
        const parsedComplaints = JSON.parse(savedComplaints);
        setComplaintHistory(parsedComplaints);
      } catch (error) {
        console.error("Error parsing saved complaints:", error);
      }
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (inputValue.trim() === '') return;
    
    const userMessage = { text: inputValue, sender: 'user' };
    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsProcessing(true);
    
    try {
      const response = await sendChatMessage(inputValue);
      const botMessage = { text: response.text, sender: 'bot' };
      
      // If this is a simulation response, add more properties
      if (response.is_simulation) {
        botMessage.isSimulation = true;
        botMessage.simulationParams = response.simulation_params;
        botMessage.simulationSummary = response.simulation_summary;
        
        // Add to simulation history for the scenarios tab
        setSimulationHistory(prev => [
          { 
            id: Date.now(),
            query: inputValue,
            response: response.text,
            params: response.simulation_params,
            summary: response.simulation_summary,
            timestamp: new Date().toISOString()
          },
          ...prev
        ]);
        
        // Switch to scenarios tab to show results
        setActiveTab('scenarios');
      }
      
      setMessages(prev => [...prev, botMessage]);
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage = { 
        text: 'Sorry, I encountered an error processing your request. Please try again.',
        sender: 'bot',
        error: true 
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleChat = () => {
    setIsOpen(!isOpen);
  };
  
  const renderMessageContent = (message) => {
    if (message.isSimulation) {
      return (
        <div className="space-y-3">
          <p>{message.text}</p>
          <div className="bg-blue-50 p-3 rounded-lg border border-blue-200 text-sm">
            <div className="font-semibold text-blue-700 mb-1">Simulation Results</div>
            <div className="text-gray-800 whitespace-pre-line">{message.simulationSummary}</div>
          </div>
        </div>
      );
    }
    
    return message.text;
  };

  // Handle complaint form input changes
  const handleComplaintChange = (e) => {
    const { name, value } = e.target;
    setComplaintData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Handle image upload
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setComplaintData(prev => ({
        ...prev,
        image: file
      }));
      
      // Create preview URL
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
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
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          
          // Store the exact coordinates in the complaintData
          setComplaintData(prev => ({
            ...prev,
            coordinates: {
              latitude,
              longitude
            },
            location: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
          }));
          
          // Try to get human-readable address as additional info only
          try {
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`
            );
            
            if (response.ok) {
              const data = await response.json();
              // Store address as secondary information
              if (data.display_name) {
                setComplaintData(prev => ({
                  ...prev,
                  locationName: data.display_name
                }));
              }
            }
          } catch (geocodeError) {
            console.error("Geocoding failed, using coordinates only:", geocodeError);
          }
          
          setLocationError(null);
        } catch (error) {
          console.error("Error getting location:", error);
          setLocationError("Failed to get your location coordinates. Please try again.");
        } finally {
          setIsGettingLocation(false);
        }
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
  
  // Add new state for location entry mode
  const [locationMode, setLocationMode] = useState('address'); // 'address', 'coordinates', or 'current'
  const [coordinatesData, setCoordinatesData] = useState({
    latitude: '',
    longitude: ''
  });
  
  // Handle manual coordinate changes
  const handleCoordinatesChange = (e) => {
    const { name, value } = e.target;
    setCoordinatesData(prev => ({
      ...prev,
      [name]: value
    }));
  };
  
  // Function to handle coordinate submission
  const applyCoordinates = () => {
    // Validate coordinates
    const lat = parseFloat(coordinatesData.latitude);
    const lng = parseFloat(coordinatesData.longitude);
    
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setLocationError("Please enter valid coordinates (latitude: -90 to 90, longitude: -180 to 180)");
      return;
    }
    
    // Store the validated coordinates in the complaint data
    setComplaintData(prev => ({
      ...prev,
      coordinates: {
        latitude: lat,
        longitude: lng
      },
      location: `${lat.toFixed(6)}, ${lng.toFixed(6)}`
    }));
    
    // Clear any previous errors
    setLocationError(null);
  };

  // Handle complaint submission
  const handleComplaintSubmit = (e) => {
    e.preventDefault();
    
    // Validate form including coordinates
    if (!complaintData.description || !complaintData.location || !complaintData.department) {
      setSubmitStatus({
        success: false,
        message: 'Please fill all required fields'
      });
      return;
    }
    
    // Create complaint object with metadata including coordinates
    const newComplaint = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      status: 'Submitted',
      referenceNumber: Math.floor(100000 + Math.random() * 900000).toString(),
      ...complaintData,
      // Ensure coordinates are included
      coordinates: complaintData.coordinates,
      image: imagePreview // Store the data URL of the image
    };
    
    // Update complaint history in state and localStorage
    const updatedComplaints = [newComplaint, ...complaintHistory];
    setComplaintHistory(updatedComplaints);
    localStorage.setItem('complaints', JSON.stringify(updatedComplaints));
    
    // Show success message
    setSubmitStatus({
      success: true,
      message: `Your complaint has been submitted successfully! Reference #: ${newComplaint.referenceNumber}`
    });
    
    // Reset form after successful submission
    setTimeout(() => {
      setComplaintData({
        description: '',
        location: '',
        coordinates: {
          latitude: '',
          longitude: ''
        },
        department: '',
        image: null
      });
      setImagePreview('');
    }, 1000);
  };

  // Format timestamp for display
  const formatTimestamp = (timestamp) => {
    return new Date(timestamp).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // New state for department detection
  const [isDepartmentLoading, setIsDepartmentLoading] = useState(false);
  const [showManualDepartment, setShowManualDepartment] = useState(false);
  
  // Add effect to automatically detect department based on description and image
  useEffect(() => {
    const detectDepartment = async () => {
      // Only run detection if we have BOTH a description with at least 10 characters AND an image
      if (complaintData.description.length < 10 || !imagePreview) {
        // If we don't have both requirements, reset any department prediction
        // if the user is not manually selecting
        if (!showManualDepartment) {
          setComplaintData(prev => ({
            ...prev,
            department: ''
          }));
        }
        return;
      }
      
      try {
        setIsDepartmentLoading(true);
        const detectedDepartment = await categorizeDepartment(complaintData.description, imagePreview);
        
        // Only update if the user hasn't manually selected a department
        if (!showManualDepartment || !complaintData.department) {
          setComplaintData(prev => ({
            ...prev,
            department: detectedDepartment
          }));
        }
      } catch (error) {
        console.error("Error detecting department:", error);
      } finally {
        setIsDepartmentLoading(false);
      }
    };
    
    // Debounce to avoid too many API calls while typing
    const timeoutId = setTimeout(() => {
      detectDepartment();
    }, 500);
    
    return () => clearTimeout(timeoutId);
  }, [complaintData.description, imagePreview, showManualDepartment]);

  // New state for geolocation
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState(null);
  
  return (
    <div className="fixed bottom-4 right-4 z-50">
      {/* Chat toggle button */}
      <button
        onClick={toggleChat}
        className="bg-blue-600 hover:bg-blue-700 text-white rounded-full p-4 shadow-lg flex items-center justify-center transition-all duration-300 transform hover:scale-105"
      >
        {isOpen ? (
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
          </svg>
        )}
      </button>

      {/* Chat window */}
      {isOpen && (
        <div className="fixed bottom-20 right-4 bg-white rounded-xl shadow-2xl border border-gray-200 w-96 max-w-[calc(100vw-2rem)] flex flex-col overflow-hidden" style={{ height: '600px', maxHeight: 'calc(100vh - 120px)' }}>
          <div className="bg-blue-600 text-white p-4 rounded-t-xl flex justify-between items-center">
            <div className="flex items-center space-x-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              <h3 className="font-semibold text-lg">Bengaluru City Assistant</h3>
            </div>
            <div className="flex space-x-2">
              <button 
                onClick={() => setActiveTab('chat')}
                className={`text-xs px-2 py-1 rounded-md transition-colors ${
                  activeTab === 'chat' ? 'bg-white text-blue-600' : 'bg-blue-700 hover:bg-blue-800 text-white'
                }`}
              >
                Chat
              </button>
              <button 
                onClick={() => setActiveTab('scenarios')}
                className={`text-xs px-2 py-1 rounded-md transition-colors ${
                  activeTab === 'scenarios' ? 'bg-white text-blue-600' : 'bg-blue-700 hover:bg-blue-800 text-white'
                }`}
              >
                Scenarios
              </button>
              <button 
                onClick={() => {
                  setActiveTab('complaint');
                  setViewMode('new');
                }}
                className={`text-xs px-2 py-1 rounded-md transition-colors ${
                  activeTab === 'complaint' ? 'bg-white text-blue-600' : 'bg-blue-700 hover:bg-blue-800 text-white'
                }`}
              >
                Complaint
              </button>
            </div>
          </div>
          
          {/* Chat tab content */}
          {activeTab === 'chat' && (
            <>
              <div className="flex-1 p-4 overflow-y-auto bg-gradient-to-b from-slate-50 to-white">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 p-6">
                    <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mb-4">
                      <svg className="w-8 h-8 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                      </svg>
                    </div>
                    <h4 className="text-lg font-medium text-gray-700 mb-2">Hi! I'm your Bengaluru City Assistant</h4>
                    <p className="text-sm">Ask me anything about traffic, air quality, weather, or explore "what if" scenarios!</p>
                    
                    <div className="mt-6 space-y-3 w-full max-w-xs">
                      {["How's the traffic at MG Road?", "Is it safe to travel to Indiranagar?", "What if there's a major traffic incident?"].map((suggestion, index) => (
                        <button 
                          key={index}
                          onClick={() => {
                            setInputValue(suggestion);
                            // Optional: Automatically submit after a short delay
                            // setTimeout(() => handleSubmit(new Event('submit')), 300);
                          }}
                          className="w-full py-2 px-4 text-left text-sm bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {messages.map((message, index) => (
                      <div 
                        key={index} 
                        className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div 
                          className={`max-w-[85%] p-3 rounded-2xl shadow-sm ${
                            message.sender === 'user' 
                              ? 'bg-blue-600 text-white rounded-br-none' 
                              : message.error
                                ? 'bg-red-50 text-red-800 rounded-bl-none border border-red-100'
                                : 'bg-white text-gray-800 rounded-bl-none border border-gray-100'
                          }`}
                        >
                          {renderMessageContent(message)}
                        </div>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
                
                {isProcessing && (
                  <div className="flex justify-start mt-4">
                    <div className="bg-white text-gray-800 p-3 rounded-lg rounded-bl-none max-w-[80%] shadow-sm border border-gray-100 flex items-center">
                      <div className="flex space-x-1">
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0s' }}></div>
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmit} className="border-t border-gray-200 p-4 flex gap-2 bg-white">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Ask anything about Bengaluru..."
                  className="flex-1 bg-gray-100 rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white border border-gray-200"
                  disabled={isProcessing}
                />
                <button
                  type="submit"
                  disabled={isProcessing || !inputValue.trim()}
                  className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-full w-10 h-10 flex items-center justify-center flex-shrink-0 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </button>
              </form>
            </>
          )}
          
          {/* Scenarios tab content */}
          {activeTab === 'scenarios' && (
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              <div className="mb-4 bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h3 className="font-semibold text-blue-800 mb-1 flex items-center">
                  <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  What-If Scenario Explorer
                </h3>
                <p className="text-sm text-gray-700">
                  Ask questions like "What if there was a major traffic incident for 3 hours?" or "What if pollution increased 2x for 6 hours?"
                </p>
              </div>
              
              {simulationHistory.length === 0 ? (
                <div className="text-center py-8 px-4 bg-white rounded-lg shadow-sm border border-gray-200">
                  <svg className="w-16 h-16 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h4 className="font-medium text-lg text-gray-700">No simulations yet</h4>
                  <p className="text-sm text-gray-500 mt-1">Ask a "what if" question to see results here</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {simulationHistory.map(sim => (
                    <div key={sim.id} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                      <div className="p-3 border-b border-gray-100 bg-gray-50 text-sm flex justify-between items-center">
                        <span className="font-medium text-gray-700">
                          {new Date(sim.timestamp).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                        <span className={`text-xs px-2 py-1 rounded-full ${
                          sim.params.type === 'traffic' 
                            ? 'bg-amber-100 text-amber-800' 
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {sim.params.type.charAt(0).toUpperCase() + sim.params.type.slice(1)}
                        </span>
                      </div>
                      <div className="p-4">
                        <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">Query</div>
                        <div className="font-medium mb-3 text-gray-800">{sim.query}</div>
                        
                        <div className="bg-blue-50 p-3 rounded-lg mb-3">
                          <div className="grid grid-cols-3 gap-2 mb-3 text-sm">
                            <div>
                              <span className="text-gray-500 text-xs">Type</span>
                              <div className="font-medium capitalize text-gray-900">{sim.params.type}</div>
                            </div>
                            <div>
                              <span className="text-gray-500 text-xs">Duration</span>
                              <div className="font-medium text-gray-900">{sim.params.duration}h</div>
                            </div>
                            <div>
                              <span className="text-gray-500 text-xs">Intensity</span>
                              <div className="font-medium text-gray-900">{sim.params.intensity}x</div>
                            </div>
                          </div>
                          
                          <div className="text-sm text-gray-700 whitespace-pre-line border-t border-blue-100 pt-2 mt-2">{sim.summary}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              
              <div className="text-center my-4">
                <button 
                  onClick={() => setActiveTab('chat')}
                  className="text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 shadow-sm transition-colors"
                >
                  Ask New Scenario Question
                </button>
              </div>
            </div>
          )}

          {/* Complaint Registration Panel */}
          {activeTab === 'complaint' && (
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              <div className="mb-4 bg-amber-50 p-3 rounded-lg border border-amber-200">
                <h3 className="font-semibold text-amber-800 mb-1 flex items-center">
                  <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  Register Municipal Complaint
                </h3>
                <p className="text-xs text-gray-700">
                  Report issues related to roads, garbage, water supply, etc. directly to the Municipal Corporation
                </p>
              </div>
              
              {/* Toggle between new complaint and history view */}
              <div className="mb-4">
                <div className="flex rounded-md shadow-sm">
                  <button
                    type="button"
                    onClick={() => setViewMode('new')}
                    className={`flex-1 py-2 px-4 text-sm font-medium text-center rounded-l-md border ${
                      viewMode === 'new'
                        ? 'bg-amber-50 text-amber-800 border-amber-300 z-10'
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    New Complaint
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('history')}
                    className={`flex-1 py-2 px-4 text-sm font-medium text-center rounded-r-md border ${
                      viewMode === 'history'
                        ? 'bg-amber-50 text-amber-800 border-amber-300 z-10'
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    My Complaints {complaintHistory.length > 0 && `(${complaintHistory.length})`}
                  </button>
                </div>
              </div>
              
              {viewMode === 'new' ? (
                // New complaint form
                submitStatus?.success ? (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                    <svg className="w-12 h-12 text-green-500 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <h4 className="text-lg font-medium text-green-800 mb-2">Complaint Registered!</h4>
                    <p className="text-sm text-green-700">{submitStatus.message}</p>
                    <div className="mt-4 flex gap-2 justify-center">
                      <button 
                        onClick={() => {
                          setSubmitStatus(null);
                          setViewMode('history');
                        }}
                        className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 transition-colors"
                      >
                        View My Complaints
                      </button>
                      <button 
                        onClick={() => setSubmitStatus(null)}
                        className="px-4 py-2 bg-white border border-green-300 rounded-md text-green-700 text-sm hover:bg-green-50 transition-colors"
                      >
                        Register Another
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleComplaintSubmit} className="space-y-4 bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                    {/* Description */}
                    <div>
                      <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">Description <span className="text-red-500">*</span></label>
                      <textarea
                        id="description"
                        name="description"
                        rows="3"
                        placeholder="Describe the issue in detail"
                        value={complaintData.description}
                        onChange={handleComplaintChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        required
                      ></textarea>
                    </div>
                    
                    {/* Location Mode Selector */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Location <span className="text-red-500">*</span></label>
                      <div className="flex rounded-md shadow-sm mb-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLocationMode('coordinates');
                            // Clear any previous location value when switching modes
                            setComplaintData(prev => ({ ...prev, location: '' }));
                          }}
                          className={`flex-1 py-1 px-2 text-xs font-medium text-center rounded-l-md border ${
                            locationMode === 'coordinates'
                              ? 'bg-blue-50 text-blue-700 border-blue-300 z-10'
                              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          Coordinates
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLocationMode('current');
                            // Clear any previous location value when switching modes
                            setComplaintData(prev => ({ ...prev, location: '' }));
                          }}
                          className={`flex-1 py-1 px-2 text-xs font-medium text-center rounded-r-md border ${
                            locationMode === 'current'
                              ? 'bg-blue-50 text-blue-700 border-blue-300 z-10'
                              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          Current
                        </button>
                      </div>

                      {/* Coordinates Input (Default and Emphasized) */}
                      {locationMode === 'coordinates' && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label htmlFor="latitude" className="block text-xs text-gray-500 mb-1">Latitude <span className="text-red-500">*</span></label>
                              <input
                                type="text"
                                id="latitude"
                                name="latitude"
                                placeholder="e.g. 12.9716"
                                value={coordinatesData.latitude}
                                onChange={handleCoordinatesChange}
                                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                required
                              />
                            </div>
                            <div>
                              <label htmlFor="longitude" className="block text-xs text-gray-500 mb-1">Longitude <span className="text-red-500">*</span></label>
                              <input
                                type="text"
                                id="longitude"
                                name="longitude"
                                placeholder="e.g. 77.5946"
                                value={coordinatesData.longitude}
                                onChange={handleCoordinatesChange}
                                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                required
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={applyCoordinates}
                            className="w-full py-1 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-sm"
                          >
                            Apply Coordinates
                          </button>
                          
                          {/* Hidden input to store actual location value for form submission */}
                          <input
                            type="hidden"
                            name="location"
                            value={complaintData.location}
                            required
                          />
                          
                          {complaintData.locationName && (
                            <div className="mt-2 text-xs text-gray-500 bg-gray-50 p-2 rounded-md">
                              <span className="font-semibold">Approximate address:</span> {complaintData.locationName}
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Current Location Button */}
                      {locationMode === 'current' && (
                        <div className="space-y-2">
                          <div className="relative">
                            <input
                              type="text"
                              id="location"
                              name="location"
                              placeholder="Coordinates will appear here"
                              value={complaintData.location}
                              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              readOnly
                              required
                            />
                            {isGettingLocation && (
                              <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                                <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                              </div>
                            )}
                          </div>
                          
                          <button
                            type="button"
                            onClick={getCurrentLocation}
                            disabled={isGettingLocation}
                            className="w-full py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-sm flex items-center justify-center disabled:opacity-50"
                          >
                            <svg className="w-4 h-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            {isGettingLocation ? 'Getting Location...' : 'Get My Current Location'}
                          </button>
                          
                          {complaintData.locationName && (
                            <div className="mt-2 text-xs text-gray-500 bg-gray-50 p-2 rounded-md">
                              <span className="font-semibold">Approximate address:</span> {complaintData.locationName}
                            </div>
                          )}
                        </div>
                      )}

                      {locationError && (
                        <p className="text-xs text-red-600 mt-1">{locationError}</p>
                      )}
                    </div>
                    
                    {/* Auto-detected Department */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-sm font-medium text-gray-700">Department <span className="text-red-500">*</span></label>
                        <button 
                          type="button"
                          onClick={() => setShowManualDepartment(!showManualDepartment)}
                          className="text-xs text-blue-600 hover:text-blue-800"
                        >
                          {showManualDepartment ? "Use AI Detection" : "Change Department"}
                        </button>
                      </div>
                      
                      {isDepartmentLoading ? (
                        <div className="flex items-center space-x-2 p-2 bg-gray-50 border border-gray-200 rounded-md">
                          <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                          <span className="text-sm text-gray-600">Analyzing submission...</span>
                        </div>
                      ) : showManualDepartment ? (
                        <select
                          id="department"
                          name="department"
                          value={complaintData.department || ''}
                          onChange={handleComplaintChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        >
                          <option value="">Select Department</option>
                          {departments.map(dept => (
                            <option key={dept} value={dept}>{dept}</option>
                          ))}
                        </select>
                      ) : (
                        <div className="p-2 bg-blue-50 border border-blue-200 rounded-md">
                          <div className="flex items-center">
                            <svg className="w-5 h-5 text-blue-500 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <div>
                              <div className="text-sm font-medium text-blue-800">
                                {complaintData.department || 
                                 (complaintData.description.length < 10 || !imagePreview ? 
                                  'Waiting for description and image...' : 
                                  'Department will be detected automatically')}
                              </div>
                              <div className="text-xs text-blue-600">
                                {!imagePreview ? 
                                  "Please upload an image to enable AI detection" : 
                                  complaintData.description.length < 10 ? 
                                    "Add more details to your description" : 
                                    "AI-detected based on your description & image"}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* Image Upload */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Upload Image <span className="text-red-500">*</span> <span className="text-xs text-gray-500">(required for AI detection)</span></label>
                      <div className="flex items-center justify-center w-full">
                        <label className={`w-full flex flex-col items-center px-4 py-6 bg-gray-50 text-gray-500 rounded-lg border-2 border-dashed cursor-pointer hover:bg-gray-100 ${!imagePreview && 'border-blue-300'}`}>
                          <div className="flex flex-col items-center justify-center">
                            {!imagePreview ? (
                              <>
                                <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <p className="mt-1 text-sm">Click to upload image</p>
                                <p className="text-xs text-blue-500 mt-1">Required for AI department detection</p>
                              </>
                            ) : (
                              <div className="relative">
                                <img src={imagePreview} alt="Preview" className="h-32 object-contain" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setImagePreview('');
                                    setComplaintData(prev => ({ ...prev, image: null }));
                                  }}
                                  className="absolute top-0 right-0 bg-red-500 text-white rounded-full p-1 transform translate-x-1/3 -translate-y-1/3"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>
                            )}
                          </div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            name="image"
                            accept="image/*"
                            className="hidden"
                            onChange={handleImageChange}
                            required
                          />
                        </label>
                      </div>
                    </div>
                    
                    {/* Error Message */}
                    {submitStatus?.success === false && (
                      <div className="text-red-600 text-sm">
                        {submitStatus.message}
                      </div>
                    )}
                    
                    {/* Submit Button */}
                    <div>
                      <button
                        type="submit"
                        className="w-full py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                      >
                        Submit Complaint
                      </button>
                    </div>
                    
                    <p className="text-xs text-gray-500 text-center">
                      All complaints are processed according to Municipal Corporation guidelines.
                      You'll receive updates at your registered phone number.
                    </p>
                  </form>
                )
              ) : (
                // Complaint History View
                <div className="space-y-4">
                  <h3 className="font-medium text-gray-800">Your Complaints</h3>
                  
                  {complaintHistory.length === 0 ? (
                    <div className="text-center py-8 px-4 bg-white rounded-lg border border-gray-200">
                      <svg className="w-16 h-16 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                      <p className="text-gray-500">No complaints submitted yet</p>
                      <button
                        onClick={() => setViewMode('new')}
                        className="mt-3 px-4 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700"
                      >
                        Register Your First Complaint
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {complaintHistory.map(complaint => (
                        <div key={complaint.id} className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <span className={`text-xs px-2 py-1 rounded-full ${
                                complaint.status === 'Resolved' 
                                  ? 'bg-green-100 text-green-800' 
                                  : complaint.status === 'In Progress' 
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}>
                                {complaint.status}
                              </span>
                              <p className="text-xs text-gray-500 mt-1">
                                Ref #{complaint.referenceNumber} • {formatTimestamp(complaint.timestamp)}
                              </p>
                            </div>
                            <span className="bg-gray-100 text-gray-800 text-xs font-medium px-2 py-1 rounded">
                              {complaint.department}
                            </span>
                          </div>
                          
                          <h4 className="font-medium text-gray-900">
                            {complaint.coordinates?.latitude && complaint.coordinates?.longitude ? 
                              `${complaint.coordinates.latitude.toFixed(6)}, ${complaint.coordinates.longitude.toFixed(6)}` :
                              complaint.location}
                          </h4>
                          <p className="text-sm text-gray-700 mt-1 line-clamp-2">{complaint.description}</p>
                          
                          {complaint.image && (
                            <div className="mt-2 border border-gray-200 rounded overflow-hidden" style={{ maxHeight: '80px' }}>
                              <img 
                                src={complaint.image} 
                                alt="Complaint evidence" 
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Chatbot;
