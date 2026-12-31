export default function NotificationPopup({
  isOpen,
  isOffline,
  notifications = [],
  onClose,
  onNavigate,
  onCompleteReminder,
}) {
  if (!isOpen || notifications.length === 0) return null

  const badgeStyles = {
    PROFILE_UPDATE: { bg: '#fef3c7', color: '#b45309', label: 'Profile Update Required', icon: '🔔' },
    PROFILE_DUE_SOON: { bg: '#fef3c7', color: '#b45309', label: 'Due Soon', icon: '⏳' },
    PROFILE_OVERDUE: { bg: '#fee2e2', color: '#dc2626', label: 'Overdue', icon: '⚠️' },
    STAFFING_DEMAND: { bg: '#ede9fe', color: '#6d28d9', label: 'Open Staffing Demand', icon: '📋' },
    SKILL_REJECTED: { bg: '#fee2e2', color: '#dc2626', label: 'Admin Rejected Skill', icon: '✕' },
    SKILL_REVISED: { bg: '#f3e8ff', color: '#7c3aed', label: 'Admin Revised Skill', icon: '↻' },
    PROJECT_REJECTED: { bg: '#fee2e2', color: '#dc2626', label: 'Admin Rejected Project', icon: '✕' },
  }

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '560px', width: '92%', borderRadius: '14px', overflow: 'hidden' }}
      >
        <div
          className="modal-header"
          style={{ background: '#fef2f2', borderBottom: '1px solid #fecaca', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '18px' }}>🚨</span>
            <h3 style={{ margin: 0, color: '#991b1b', fontSize: '16px' }}>
              Action Required ({notifications.length})
            </h3>
            {isOffline && (
              <span
                className="badge"
                style={{ background: '#334155', color: '#f8fafc', fontSize: '10.5px', fontWeight: '700' }}
              >
                Offline Cached
              </span>
            )}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close notifications">
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '60vh', overflowY: 'auto' }}>
          <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
            The following profile updates and admin validation decisions need your attention{isOffline ? ' (shown from offline cache)' : ''}:
          </p>

          {notifications.map((item) => {
            const st = badgeStyles[item.type] || badgeStyles.PROFILE_UPDATE
            return (
              <div
                key={item.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderLeft: `4px solid ${st.color}`,
                  borderRadius: '10px',
                  padding: '12px 14px',
                  background: '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a' }}>
                    {st.icon} {item.title}
                  </span>
                  <span
                    className="badge"
                    style={{ background: st.bg, color: st.color, fontSize: '10.5px', fontWeight: '800' }}
                  >
                    {st.label}
                  </span>
                </div>
                <p style={{ margin: '4px 0 10px 0', fontSize: '12.5px', color: '#475569', lineHeight: '1.45' }}>
                  {item.message}
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: '11.5px', padding: '4px 10px' }}
                    onClick={() => {
                      if (onNavigate) onNavigate(item.targetTab || 'validation-status')
                      onClose()
                    }}
                  >
                    {item.actionLabel || 'Review Now →'}
                  </button>
                  {item.type === 'PROFILE_UPDATE' && onCompleteReminder && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '11.5px', padding: '4px 10px' }}
                      onClick={() => onCompleteReminder()}
                    >
                      Mark Done
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}
