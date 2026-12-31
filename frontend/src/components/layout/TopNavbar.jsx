export default function TopNavbar({
  currentTab,
  profile,
  health,
  notificationCount = 0,
  onOpenNotifications,
  onNavigate,
  onLogout,
}) {
  const getTabHeading = () => {
    switch (currentTab) {
      case "overview":
        return "Dashboard";
      case "validation-status":
        return "Validation Status";
      case "profile-setup":
        return "Profile Setup";
      case "resume-upload":
        return "AI Recommendations & Resume Parsing";
      case "projects":
        return "Project Experience";
      case "skills":
      case "skills-technical":
        return "Technical Competency Ratings";
      case "skills-domain":
        return "Domain Competency Ratings";
      case "skills-functional":
        return "Functional Role Ratings";
      case "gap-analysis":
        return "Competency Gap Analysis";
      case "certifications":
        return "Professional Certifications";
      case "resume":
        return "Customer-Facing Resume";
      default:
        return "Validation Status";
    }
  };

  const daysUntilDue = health?.days_until_due ?? profile?.days_until_due ?? 90;
  const daysSince =
    health?.days_since_update ?? profile?.days_since_update ?? 0;
  const status =
    health?.freshness_status || profile?.freshness_status || "FRESH";
  const isOverdue = status === "OVERDUE" || daysUntilDue === 0;
  const isWarning = !isOverdue && (status === "WARNING" || daysUntilDue <= 15);

  const pillStyle = isOverdue
    ? { background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca" }
    : isWarning
      ? { background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" }
      : {
          background: "#f0fdf4",
          color: "#15803d",
          border: "1px solid #bbf7d0",
        };

  const pillLabel = isOverdue
    ? `⚠️ Refresh overdue (${daysSince}d)`
    : isWarning
      ? `⚠️ Update due in ${daysUntilDue} days`
      : `🟢 Fresh · Update due in ${daysUntilDue} days`;

  return (
    <header className="top-navbar no-print">
      <h1>{getTabHeading()}</h1>
      <div
        className="navbar-actions"
        style={{ display: "flex", alignItems: "center", gap: "10px" }}
      >
        <button
          type="button"
          onClick={() => onNavigate && onNavigate("overview")}
          style={{
            ...pillStyle,
            padding: "6px 12px",
            borderRadius: "99px",
            fontSize: "12.5px",
            fontWeight: "600",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            cursor: "pointer",
          }}
          title="View Profile Freshness & Health"
        >
          <span>{pillLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenNotifications && onOpenNotifications()}
          className="btn btn-secondary btn-sm"
          title="View Notifications"
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
          }}
        >
          <span>🔔</span>
          {notificationCount > 0 && (
            <span
              style={{
                background: "#dc2626",
                color: "#fff",
                borderRadius: "99px",
                fontSize: "10px",
                fontWeight: "800",
                padding: "1px 6px",
              }}
            >
              {notificationCount}
            </span>
          )}
        </button>
        {/* <button onClick={() => onNavigate && onNavigate('profile-setup')} className="btn btn-primary btn-sm" style={{ fontWeight: '700' }}>
          + Update Profile
        </button> */}
        <button
          onClick={onLogout}
          className="btn btn-secondary btn-sm"
          title="Log Out"
        >
          Sign Out
        </button>
      </div>
    </header>
  );
}
