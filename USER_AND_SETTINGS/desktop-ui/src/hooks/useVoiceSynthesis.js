import React, { useEffect, useState, useRef, useCallback } from 'react';

/**
 * Hook to manage Text-to-Speech using the Web Speech API.
 * It simulates a robotic voice by lowering pitch and rate.
 * Returns an `isSpeaking` boolean state that can be bound to 3D animations.
 */
export function useVoiceSynthesis() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const synthRef = useRef(window.speechSynthesis);
  const voiceRef = useRef(null);

  // Load voices and select the most robotic sounding one available (usually a deep male or system voice)
  useEffect(() => {
    const loadVoices = () => {
      const voices = synthRef.current.getVoices();
      if (voices.length > 0) {
        // Try to find a Microsoft or Google specific voice that sounds deep/robotic
        // Fallback to the first available English voice
        const preferred = voices.find(v => 
          v.name.includes('Zira') || 
          v.name.includes('David') || 
          (v.lang.includes('en') && v.name.toLowerCase().includes('male'))
        );
        voiceRef.current = preferred || voices.find(v => v.lang.includes('en')) || voices[0];
      }
    };

    loadVoices();
    if (speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  const speak = useCallback((text) => {
    if (!synthRef.current) return;

    // Cancel any ongoing speech
    synthRef.current.cancel();

    // Strip markdown characters before speaking so it doesn't read out "**" or "###"
    const cleanText = text.replace(/[*_#]/g, '').replace(/\[.*?\]\(.*?\)/g, 'link');

    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    // Robotic settings
    utterance.pitch = 0.3; // Low pitch
    utterance.rate = 0.85; // Slightly slower, deliberate pace
    utterance.volume = 1;
    
    if (voiceRef.current) {
      utterance.voice = voiceRef.current;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    synthRef.current.speak(utterance);
  }, []);

  return { isSpeaking, speak };
}
