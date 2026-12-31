export default function Sidebar({
  currentTab,
  setCurrentTab,
  profile,
  user,
  pendingCount = 0,
  onLogout,
  mobileOpen = false,
  onToggleMobile,
  onCloseMobile,
}) {
  const handleSelectTab = (tab) => {
    setCurrentTab(tab);
    if (onCloseMobile) onCloseMobile();
  };
  const avatarLetter = (profile?.user?.first_name ||
    user?.username ||
    "A")[0].toUpperCase();
  const displayName =
    `${profile?.user?.first_name || ""} ${profile?.user?.last_name || user?.username || ""}`.trim();

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => onCloseMobile && onCloseMobile()}
        />
      )}
      <button
        type="button"
        className={`mobile-sidebar-toggle ${mobileOpen ? "open" : ""}`}
        onClick={() => onToggleMobile && onToggleMobile()}
        aria-label={mobileOpen ? "Hide navigation menu" : "Show navigation menu"}
        title={mobileOpen ? "Hide menu" : "Show menu"}
      >
        {mobileOpen ? "‹" : "›"}
      </button>
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
      <div className="sidebar-brand">
        <div className="logo-badge">T</div>
        <div className="brand-text">
          <h2>TalentRMG</h2>
          <span>Engineer Portal</span>
        </div>
      </div>

      <div className="nav-section-title">My Profile</div>
      <button
        className={`nav-item ${currentTab === "overview" ? "active" : ""}`}
        onClick={() => handleSelectTab("overview")}
      >
        <span>🏠</span> Dashboard
      </button>

      <button
        className={`nav-item ${currentTab === "profile-setup" ? "active" : ""}`}
        onClick={() => handleSelectTab("profile-setup")}
      >
        <span>👤</span> Profile Setup
      </button>

      <button
        className={`nav-item ${currentTab === "projects" ? "active" : ""}`}
        onClick={() => handleSelectTab("projects")}
      >
        <span>💼</span> Project Experience
      </button>

      <div className="nav-section-title">Competencies</div>
      <button
        className={`nav-item ${currentTab === "skills-technical" || currentTab === "skills" ? "active" : ""}`}
        onClick={() => handleSelectTab("skills-technical")}
      >
        <span>⚙️</span> Manage Skills
      </button>

      <button
        className={`nav-item ${currentTab === "resume-upload" ? "active" : ""}`}
        onClick={() => handleSelectTab("resume-upload")}
      >
        <span>🤖</span> AI & Resume Recommendations
      </button>

      <button
        className={`nav-item ${currentTab === "validation-status" ? "active" : ""}`}
        onClick={() => handleSelectTab("validation-status")}
      >
        <span>✅</span> Validation Status
        <span
          className="nav-badge"
          style={{
            background: "#ea580c",
            color: "#fff",
            borderRadius: "50%",
            minWidth: "18px",
            height: "18px",
            display: "grid",
            placeItems: "center",
            padding: "0 4px",
            fontSize: "11px",
            fontWeight: "800",
          }}
        >
          {pendingCount}
        </span>
      </button>

      <div className="nav-section-title">Growth</div>
      <button
        className={`nav-item ${currentTab === "gap-analysis" ? "active" : ""}`}
        onClick={() => handleSelectTab("gap-analysis")}
      >
        <span>📊</span> Gap Analysis
      </button>

      <button
        className={`nav-item ${currentTab === "certifications" ? "active" : ""}`}
        onClick={() => handleSelectTab("certifications")}
      >
        <span>🎓</span> Certifications
      </button>

      <div className="nav-section-title">Export</div>
      <button
        className={`nav-item ${currentTab === "resume" ? "active" : ""}`}
        onClick={() => setCurrentTab("resume")}
      >
        <span>📄</span> Generate Resume
      </button>

      {/* {onOpenRoadmap && (
        <button className="nav-item" onClick={onOpenRoadmap} style={{ marginTop: '4px', color: '#3b82f6', fontWeight: '600' }}>
          <span>📅</span> 4-Week Roadmap
        </button>
      )} */}

      {/* Sidebar Footer */}
      <div className="sidebar-user">
        <div className="user-avatar">{avatarLetter}</div>
        <div className="user-details">
          <div className="user-name">{displayName?.toUpperCase()}</div>
          <div className="user-role">
            {profile?.employee_id} · {profile?.designation}
          </div>
        </div>
        <button
          onClick={onLogout}
          className="btn btn-secondary btn-sm"
          style={{ padding: "6px 8px" }}
          title="Sign out"
        >
          🚪
        </button>
      </div>
    </aside>
    </>
  );
}
