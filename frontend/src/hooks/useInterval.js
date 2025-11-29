import { useEffect, useRef } from 'react';

/**
 * Custom hook for handling intervals in React
 * @param {Function} callback - Function to call at each interval
 * @param {Number} delay - Interval delay in milliseconds, null to pause
 */
function useInterval(callback, delay) {
  const savedCallback = useRef();

  // Remember the latest callback
  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  // Set up the interval
  useEffect(() => {
    function tick() {
      savedCallback.current();
    }
    
    if (delay !== null) {
      const id = setInterval(tick, delay);
      return () => clearInterval(id);
    }
  }, [delay]);
}

export default useInterval;
