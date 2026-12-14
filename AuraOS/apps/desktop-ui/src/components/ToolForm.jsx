import React, { useState } from 'react';

const TOOL_SCHEMAS = {
  github_create_repo: [
    { name: 'repo_name', label: 'Repository Name', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'text', required: false },
    { name: 'private', label: 'Private Repository', type: 'checkbox', required: false }
  ],
  github_fork_repo: [
    { name: 'repo_name', label: 'Target Repo (owner/repo)', type: 'text', required: true }
  ],
  github_open_pr: [
    { name: 'repo_name', label: 'Repository (owner/repo)', type: 'text', required: true },
    { name: 'title', label: 'PR Title', type: 'text', required: true },
    { name: 'head', label: 'Head Branch', type: 'text', required: true },
    { name: 'base', label: 'Base Branch', type: 'text', required: true },
    { name: 'body', label: 'PR Description', type: 'textarea', required: true }
  ],
  github_merge_pr: [
    { name: 'repo_name', label: 'Repository (owner/repo)', type: 'text', required: true },
    { name: 'pr_number', label: 'PR Number', type: 'text', required: true }
  ],
  github_create_issue: [
    { name: 'repo_name', label: 'Repository (owner/repo)', type: 'text', required: true },
    { name: 'title', label: 'Issue Title', type: 'text', required: true },
    { name: 'body', label: 'Issue Description', type: 'textarea', required: true }
  ],
  github_trigger_workflow: [
    { name: 'repo_name', label: 'Repository (owner/repo)', type: 'text', required: true },
    { name: 'workflow_id', label: 'Workflow ID or Filename', type: 'text', required: true },
    { name: 'ref', label: 'Branch / Tag Name', type: 'text', required: true }
  ],
  generic: [
    { name: 'prompt', label: 'Additional Context', type: 'text', required: true }
  ]
};

export default function ToolForm({ config, onSubmit, onCancel }) {
  const { tool, title, accent = '#00dd66' } = config;
  const fields = TOOL_SCHEMAS[tool] || TOOL_SCHEMAS.generic;
  
  const [formData, setFormData] = useState({});

  const handleChange = (e, field) => {
    const value = field.type === 'checkbox' ? e.target.checked : e.target.value;
    setFormData(prev => ({ ...prev, [field.name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(tool, formData);
  };

  return (
    <div className="tool-form-container" style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '15px', boxSizing: 'border-box', color: accent }}>
      <div style={{ marginBottom: '15px', letterSpacing: '1px', borderBottom: `1px solid ${accent}50`, paddingBottom: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '14px', textTransform: 'uppercase' }}>CONFIGURE: {title}</h3>
        <p style={{ margin: '5px 0 0 0', fontSize: '10px', opacity: 0.7 }}>AWAITING PARAMETERS FOR {tool}</p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: '15px', overflowY: 'auto' }}>
        {fields.map(field => (
          <div key={field.name} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <label style={{ fontSize: '10px', letterSpacing: '1px', opacity: 0.9 }}>
              {field.label} {field.required && '*'}
            </label>
            {field.type === 'textarea' ? (
              <textarea
                required={field.required}
                onChange={(e) => handleChange(e, field)}
                style={{
                  background: `${accent}10`,
                  border: `1px solid ${accent}50`,
                  color: 'white',
                  padding: '8px',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  outline: 'none',
                  minHeight: '60px',
                  resize: 'vertical'
                }}
              />
            ) : field.type === 'checkbox' ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '12px', color: 'white' }}>
                <input
                  type="checkbox"
                  onChange={(e) => handleChange(e, field)}
                  style={{ accentColor: accent, width: '16px', height: '16px' }}
                />
                Enable
              </label>
            ) : (
              <input
                type="text"
                required={field.required}
                onChange={(e) => handleChange(e, field)}
                style={{
                  background: `${accent}10`,
                  border: `1px solid ${accent}50`,
                  color: 'white',
                  padding: '8px',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  outline: 'none'
                }}
              />
            )}
          </div>
        ))}

        <div style={{ display: 'flex', gap: '10px', marginTop: 'auto', paddingTop: '15px' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              flex: 1,
              background: 'transparent',
              border: `1px solid ${accent}50`,
              color: accent,
              padding: '10px',
              cursor: 'pointer',
              fontFamily: 'monospace',
              letterSpacing: '1px',
              textTransform: 'uppercase',
              fontSize: '11px',
              transition: 'all 0.2s'
            }}
            onMouseOver={(e) => e.target.style.background = `${accent}20`}
            onMouseOut={(e) => e.target.style.background = 'transparent'}
          >
            Abort
          </button>
          <button
            type="submit"
            style={{
              flex: 2,
              background: `${accent}30`,
              border: `1px solid ${accent}`,
              color: accent,
              padding: '10px',
              cursor: 'pointer',
              fontFamily: 'monospace',
              letterSpacing: '1px',
              textTransform: 'uppercase',
              fontSize: '11px',
              fontWeight: 'bold',
              boxShadow: `0 0 10px ${accent}40`,
              transition: 'all 0.2s'
            }}
            onMouseOver={(e) => e.target.style.background = `${accent}50`}
            onMouseOut={(e) => e.target.style.background = `${accent}30`}
          >
            Initiate Sequence
          </button>
        </div>
      </form>
    </div>
  );
}
