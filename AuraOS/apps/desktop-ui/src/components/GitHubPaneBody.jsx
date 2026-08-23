import React, { useState, useEffect } from 'react';

export default function GitHubPaneBody({ onQuickAction }) {
  const [data, setData] = useState({
    profile: null,
    recent_repos: [],
    operations: [],
    heatmap: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('http://localhost:8000/api/github/dashboard')
      .then(res => res.json())
      .then(result => {
        if (result.success) {
          setData(result);
        } else {
          setError(result.error || 'Failed to connect to GitHub');
        }
      })
      .catch(err => setError(err.toString()))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="gh-dashboard"><div style={{color: 'var(--phosphor)', padding: '20px'}}>Connecting to GitHub...</div></div>;
  if (error) return <div className="gh-dashboard"><div style={{color: 'var(--accent-red)', padding: '20px'}}>Error: {error}. Please check your GITHUB_PAT in .env.</div></div>;

  const { profile, recent_repos, operations, heatmap } = data;

  return (
    <div className="gh-dashboard anim-slide-in">
      {/* ── LEFT COLUMN: Operations Feed ── */}
      <div className="gh-col gh-col--left">
        <div className="gh-header">
          <span>Operations</span>
          <span className="gh-badge-count">{operations.length}</span>
        </div>
        <div className="gh-filters">
          <div className="gh-filter gh-filter--active">All</div>
          <div className="gh-filter">Running</div>
          <div className="gh-filter">Completed</div>
        </div>
        <div className="gh-operations-list">
          {operations.map((op, i) => (
            <div key={i} className={`gh-op-card gh-op-card--${op.status}`}>
              <div className="gh-op-card-header">
                <div className="gh-op-title-row">
                  <span className={`gh-status-icon gh-status-icon--${op.status}`}>
                    {op.status === 'success' ? '✔' : '⟳'}
                  </span>
                  <span className="gh-op-title">{op.title}</span>
                </div>
                <span className="gh-op-time">{op.time}</span>
              </div>
              <div className="gh-op-desc">{op.desc}</div>
              <div className="gh-op-badges">
                {op.badges.map(b => <span key={b} className="gh-badge">{b}</span>)}
              </div>
              <div className="gh-op-actions">
                <button className="gh-op-btn" onClick={() => onQuickAction && onQuickAction(`Check logs for ${op.title}`)}>View Logs</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── CENTER COLUMN: HERO & PROMPTS ── */}
      <div className="gh-col gh-col--center">
        <div className="gh-hero">
          <div className="gh-hero-icon-container">
            <div className="gh-hero-glow"></div>
            <div className="gh-hero-icon">⬡</div>
          </div>
          <div className="gh-hero-title">Command <span className="gh-hero-highlight">GitHub</span></div>
          <div className="gh-hero-subtitle">Sys-Admin is connected to your API</div>
        </div>
        
        <div className="gh-prompts-grid">
          <div className="gh-prompt-card" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_create_repo', agent: 'sys_admin', title: 'Create Repository' })}>
            <span className="gh-prompt-icon">⚡</span>
            <span>Create a new repo</span>
          </div>
          <div className="gh-prompt-card" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_fork_repo', agent: 'sys_admin', title: 'Fork Repository' })}>
            <span className="gh-prompt-icon">🍴</span>
            <span>Fork a repository</span>
          </div>
          <div className="gh-prompt-card" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_open_pr', agent: 'sys_admin', title: 'Open Pull Request' })}>
            <span className="gh-prompt-icon">🔄</span>
            <span>Open Pull Request</span>
          </div>
          <div className="gh-prompt-card" onClick={() => onQuickAction && onQuickAction("Check git status")}>
            <span className="gh-prompt-icon">🔍</span>
            <span>Check git status</span>
          </div>
        </div>
      </div>

      {/* ── RIGHT COLUMN: CONTEXT & PROFILE ── */}
      <div className="gh-col gh-col--right">
        {profile && (
          <div className="gh-section">
            <div className="gh-section-title">PROFILE</div>
            <div className="gh-profile">
              <div className="gh-profile-avatar">
                {profile.avatarUrl ? <img src={profile.avatarUrl} alt="avatar" style={{width: '100%', borderRadius: '50%'}} /> : profile.name.charAt(0)}
              </div>
              <div>
                <div className="gh-profile-name">{profile.name} <span className="gh-verified">✔</span></div>
                <div className="gh-profile-handle">{profile.handle}</div>
              </div>
            </div>
            <div className="gh-profile-bio">{profile.bio}</div>
            <div className="gh-profile-stats">
              <span><strong>{profile.repos}</strong> Repos</span>
              <span><strong>{profile.followers}</strong> Followers</span>
            </div>

            <div className="gh-quick-actions-grid">
              <button className="gh-action-btn" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_open_pr', agent: 'sys_admin', title: 'Open PR' })}>⎇ Open PR</button>
              <button className="gh-action-btn" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_merge_pr', agent: 'sys_admin', title: 'Merge PR' })}>✔ Merge PR</button>
              <button className="gh-action-btn" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_create_issue', agent: 'sys_admin', title: 'New Issue' })}>⚠ New Issue</button>
              <button className="gh-action-btn" onClick={() => onQuickAction && onQuickAction({ type: 'form', tool: 'github_trigger_workflow', agent: 'sys_admin', title: 'Trigger CI' })}>▶ Run CI</button>
            </div>
          </div>
        )}

        <div className="gh-section">
          <div className="gh-section-title">CONTRIBUTIONS</div>
          <div className="gh-heatmap">
            {heatmap.map((val, i) => (
              <div key={i} className={`gh-heat-cell gh-heat-cell--${val}`} title={`Activity level ${val}`}></div>
            ))}
          </div>
        </div>

        <div className="gh-section">
          <div className="gh-section-title">RECENT REPOSITORIES</div>
          <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
            {recent_repos.map(r => (
              <div key={r.name} className="gh-recent-repo">
                <div className="gh-recent-repo-header">
                  <span>{r.name}</span>
                  <span className="gh-repo-stars">★ {r.stars}</span>
                </div>
                <div className="gh-recent-repo-meta">{r.language || 'Code'} • {r.full_name}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
