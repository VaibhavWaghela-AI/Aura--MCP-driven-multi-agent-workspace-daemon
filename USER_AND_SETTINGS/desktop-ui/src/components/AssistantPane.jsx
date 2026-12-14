import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

export default function AssistantPane({ onQuickAction, finalResponse }) {
  const [data, setData] = useState({ calendar: [], emails: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('http://localhost:8000/api/assistant/dashboard')
      .then((res) => res.json())
      .then((json) => {
        if (!json.success) {
          setError(json.error);
        } else {
          setData(json);
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="gh-dashboard">
        <div style={{ color: '#ffffff', padding: '20px' }}>Loading Assistant Data...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="gh-dashboard">
        <div style={{ color: '#e5e5e5', padding: '20px' }}>Error: {error}</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      
      {/* ── FINAL RESPONSE BANNER ── */}
      <AnimatePresence>
        {finalResponse && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            style={{
              margin: '16px',
              padding: '16px',
              background: 'linear-gradient(135deg, rgba(245,0,87,0.1) 0%, rgba(0,229,255,0.1) 100%)',
              border: '1px solid rgba(245,0,87,0.3)',
              borderLeft: '4px solid #f50057',
              borderRadius: '4px',
              color: '#fff',
              textShadow: '0 0 10px rgba(255,255,255,0.5)',
              fontFamily: 'monospace',
              fontSize: '0.9rem',
              lineHeight: '1.5',
              boxShadow: '0 4px 20px rgba(245,0,87,0.15)',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {/* Animated scanline effect for the text box */}
            <div style={{
              position: 'absolute',
              top: 0, left: 0, right: 0, height: '100%',
              background: 'linear-gradient(to bottom, transparent 0%, rgba(255,255,255,0.05) 50%, transparent 100%)',
              backgroundSize: '100% 4px',
              pointerEvents: 'none',
              zIndex: 1
            }}></div>
            <strong style={{ color: '#ffffff', display: 'block', marginBottom: '8px' }}>[AI SYS-OP REPORT]</strong>
            {finalResponse}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="gh-dashboard anim-slide-in" style={{ gridTemplateColumns: '1fr 1fr', flex: 1, overflowY: 'auto' }}>
        
        {/* ── LEFT COLUMN: CALENDAR ── */}
      <div className="gh-col gh-col--left">
        <div className="gh-header">
          <span style={{ color: '#ffffff' }}>Upcoming Protocol (Calendar)</span>
          <span className="gh-badge-count">{data.calendar?.length || 0}</span>
        </div>
        
        <div className="gh-operations-list">
          {data.calendar_error ? (
            <div className="gh-op-card gh-op-card--failed">
              <div className="gh-op-title-row"><span className="gh-status-icon gh-status-icon--failed">X</span><span className="gh-op-title">Sync Error</span></div>
              <div className="gh-op-desc">{data.calendar_error}</div>
            </div>
          ) : data.calendar.length === 0 ? (
            <div className="gh-op-card gh-op-card--success">
              <div className="gh-op-title-row"><span className="gh-status-icon gh-status-icon--success">✔</span><span className="gh-op-title">Clear Schedule</span></div>
              <div className="gh-op-desc">No events scheduled for today.</div>
            </div>
          ) : (
            data.calendar.map((ev, idx) => {
              const d = new Date(ev.start);
              return (
                <div key={idx} className="gh-op-card gh-op-card--running" style={{ borderLeftColor: '#d4d4d4' }}>
                  <div className="gh-op-card-header">
                    <div className="gh-op-header">
                      <span className="gh-status-icon gh-status-icon--running" style={{ color: '#d4d4d4' }}>⟳</span>
                      <span className="gh-op-title" style={{ color: '#d4d4d4' }}>{ev.summary}</span>
                    </div>
                    <span className="gh-op-time" style={{ color: '#d4d4d4' }}>
                      {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {ev.link && (
                    <div className="gh-op-actions">
                      <button className="gh-op-btn" onClick={() => window.open(ev.link, '_blank')}>View Event</button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── RIGHT COLUMN: GMAIL ── */}
      <div className="gh-col gh-col--right">
        <div className="gh-header">
          <span style={{ color: '#ffffff' }}>Unread Transmissions (Gmail)</span>
          <span className="gh-badge-count">{data.emails?.length || 0}</span>
        </div>
        
        <div className="gh-operations-list">
          {data.gmail_error ? (
            <div className="gh-op-card gh-op-card--failed">
              <div className="gh-op-title-row"><span className="gh-status-icon gh-status-icon--failed">X</span><span className="gh-op-title">Sync Error</span></div>
              <div className="gh-op-desc">{data.gmail_error}</div>
            </div>
          ) : data.emails.length === 0 ? (
            <div className="gh-op-card gh-op-card--success">
              <div className="gh-op-title-row"><span className="gh-status-icon gh-status-icon--success">✔</span><span className="gh-op-title">Inbox Zero</span></div>
              <div className="gh-op-desc">No unread messages found.</div>
            </div>
          ) : (
            data.emails.map((msg, idx) => (
              <div key={idx} className="gh-op-card gh-op-card--running" style={{ borderLeftColor: '#e5e5e5' }}>
                <div className="gh-op-card-header">
                    <div className="gh-op-header" style={{ alignItems: 'flex-start' }}>
                      <span className="gh-status-icon gh-status-icon--running" style={{ color: '#e5e5e5' }}>✉</span>
                      <span className="gh-op-title" style={{ color: '#e5e5e5', whiteSpace: 'normal', display: 'block', wordBreak: 'break-word', maxWidth: '80%' }}>
                      {msg.subject}
                    </span>
                  </div>
                </div>
                <div className="gh-op-desc" style={{ marginTop: '8px' }}>
                  <strong style={{ color: '#e5e5e5' }}>FROM:</strong> {msg.sender}
                  <br /><br />
                  <span style={{ fontStyle: 'italic', opacity: 0.8 }}>"{msg.snippet}"</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

    </div>
    </div>
  );
}
