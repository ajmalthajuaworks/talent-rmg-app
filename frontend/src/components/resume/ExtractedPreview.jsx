// ExtractedPreview.jsx — Displays parsed projects and skills preview with cherry-pick selection
import { useState } from "react";

const RATING_OPTIONS = [
  "ZERO",
  "TRAINED",
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
  "EXPERT",
];
const RATING_EXP_LABELS = {
  ZERO: "0 experience",
  TRAINED: "6 months",
  BEGINNER: "1 year",
  INTERMEDIATE: "1.5–2 years",
  ADVANCED: "2–4.5 years",
  EXPERT: "5+ years",
};
const toText = (v) =>
  Array.isArray(v)
    ? v.join(", ")
    : v && typeof v === "object"
      ? JSON.stringify(v)
      : String(v ?? "");
const toTags = (v) =>
  (Array.isArray(v) ? v : toText(v).split(","))
    .map((t) => String(t).trim())
    .filter(Boolean);

export default function ExtractedPreview({
  extractionResult,
  imported,
  onImport,
}) {
  const [decisions, setDecisions] = useState(() => {
    const initial = {};
    (extractionResult?.extractedSkills || []).forEach((_, idx) => {
      initial[idx] = false;
    });
    return initial;
  });
  const [projectDecisions, setProjectDecisions] = useState(() => {
    const initial = {};
    (extractionResult?.extractedProjects || []).forEach((_, idx) => {
      initial[idx] = false;
    });
    return initial;
  });
  const [ratingOverrides, setRatingOverrides] = useState({});

  if (!extractionResult) return null;

  const skills = Array.isArray(extractionResult.extractedSkills)
    ? extractionResult.extractedSkills.filter(
        (s) => s && (typeof s === "string" || s.name),
      )
    : [];
  const projects = Array.isArray(extractionResult.extractedProjects)
    ? extractionResult.extractedProjects.filter(
        (p) => p && typeof p === "object",
      )
    : [];
  const getRating = (s, idx) =>
    ratingOverrides[idx] || s.suggestedRating || "ZERO";
  const acceptedSkills = skills
    .map((s, idx) => ({ ...s, self_assessed_rating: getRating(s, idx) }))
    .filter((_, idx) => decisions[idx] === true);
  const acceptedProjects = projects.filter(
    (_, idx) => projectDecisions[idx] === true,
  );

  const handleToggle = (idx, status) => {
    setDecisions((prev) => ({
      ...prev,
      [idx]: prev[idx] === status ? null : status,
    }));
  };

  const handleProjectToggle = (idx, status) => {
    setProjectDecisions((prev) => ({
      ...prev,
      [idx]: prev[idx] === status ? null : status,
    }));
  };

  const handleSelectAll = (status) => {
    const updated = {};
    skills.forEach((_, idx) => {
      updated[idx] = status;
    });
    setDecisions(updated);
  };

  const handleSelectAllProjects = (status) => {
    const updated = {};
    projects.forEach((_, idx) => {
      updated[idx] = status;
    });
    setProjectDecisions(updated);
  };

  const handleApply = () => {
    onImport({
      ...extractionResult,
      extractedSkills: acceptedSkills,
      extractedProjects: acceptedProjects,
    });
  };

  return (
    <div style={{ marginTop: "24px" }}>
      <div
        className="alert alert-success"
        style={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <div>
          <strong>Extraction Complete:</strong> Identified{" "}
          <strong>{projects.length} projects</strong> and{" "}
          <strong>{skills.length} skills</strong>.
          <span
            style={{ marginLeft: "6px", color: "#166534", fontWeight: "600" }}
          >
            ({acceptedSkills.length} skills & {acceptedProjects.length} projects selected)
          </span>
        </div>
        {!imported ? (
          <button
            onClick={handleApply}
            disabled={acceptedSkills.length === 0 && acceptedProjects.length === 0}
            className="btn btn-primary btn-sm"
          >
            ✓ Click to apply ({acceptedSkills.length} Skills & {acceptedProjects.length}{" "}
            Projects)
          </button>
        ) : (
          <span
            className="badge badge-approved"
            style={{ fontSize: "13px", padding: "6px 12px" }}
          >
            ✓ Applied to Profile
          </span>
        )}
      </div>

      {/* Projects Preview */}
      <div style={{ marginBottom: "24px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "12px",
          }}
        >
          <h4
            style={{
              fontSize: "14px",
              fontWeight: "700",
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span>💼</span> Extracted Project Experiences ({projects.length})
          </h4>
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              onClick={() => handleSelectAllProjects(true)}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: "11.5px", padding: "3px 8px" }}
            >
              ✓ Select All
            </button>
            <button
              type="button"
              onClick={() => handleSelectAllProjects(false)}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: "11.5px", padding: "3px 8px" }}
            >
              ✕ Deselect All
            </button>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {projects.map((p, idx) => {
            const projState = projectDecisions[idx];
            const isProjAccepted = projState === true;
            const isProjExcluded = projState === "excluded";
            return (
              <div
                key={idx}
                style={{
                  border: isProjAccepted ? "1.5px solid #16a34a" : "1px solid #e2e8f0",
                  borderRadius: "10px",
                  padding: "16px",
                  background: isProjAccepted ? "#f0fdf4" : "#fff",
                  opacity: isProjExcluded ? 0.45 : 1,
                  transition: "all 0.15s ease",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                    marginBottom: "6px",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
                    <div style={{ display: "flex", gap: "4px", marginTop: "2px" }}>
                      <button
                        type="button"
                        onClick={() => handleProjectToggle(idx, true)}
                        title="Select project for import"
                        className="btn btn-sm"
                        style={{
                          padding: "3px 9px",
                          fontSize: "12px",
                          fontWeight: "800",
                          background: isProjAccepted ? "#16a34a" : "#f8fafc",
                          color: isProjAccepted ? "#ffffff" : "#16a34a",
                          border: isProjAccepted ? "1px solid #15803d" : "1px solid #bbf7d0",
                        }}
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        onClick={() => handleProjectToggle(idx, "excluded")}
                        title="Remove / Exclude project from import"
                        className="btn btn-sm"
                        style={{
                          padding: "3px 9px",
                          fontSize: "12px",
                          fontWeight: "800",
                          background: isProjExcluded ? "#dc2626" : "#f8fafc",
                          color: isProjExcluded ? "#ffffff" : "#64748b",
                          border: isProjExcluded ? "1px solid #b91c1c" : "1px solid #e2e8f0",
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: "15px",
                          fontWeight: "700",
                          color: "#0f172a",
                        }}
                      >
                        {toText(p.project_name)}
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        <strong>{toText(p.customer_or_employer)}</strong> ·{" "}
                        {toText(p.industry)} · {toText(p.start_date)} to{" "}
                        {toText(p.end_date) || "Present"}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span className="badge badge-rating">High Confidence</span>
                    {isProjAccepted ? (
                      <button
                        type="button"
                        onClick={() => !imported && handleApply()}
                        className="badge badge-pending"
                        style={{
                          color: "#15803d",
                          background: "#dcfce7",
                          border: "1px solid #86efac",
                          cursor: imported ? "default" : "pointer",
                        }}
                        title="Click to apply selected items to profile"
                      >
                        ✓ Click to apply
                      </button>
                    ) : isProjExcluded ? (
                      <span className="badge badge-rejected">✕ Excluded</span>
                    ) : null}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: "13px",
                    color: "#334155",
                    margin: "8px 0",
                    lineHeight: "1.4",
                  }}
                >
                  {toText(p.individual_responsibilities)}
                </div>
                <div>
                  {toTags(p.technology_stack).map((t, i) => (
                    <span key={i} className="badge-tag">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Skills Preview with Cherry-Picking */}
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "12px",
          }}
        >
          <h4
            style={{
              fontSize: "14px",
              fontWeight: "700",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              margin: 0,
            }}
          >
            <span>⚙️</span> Proposed Skill Taxonomy Mappings ({skills.length}{" "}
            items)
          </h4>
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              onClick={() => handleSelectAll(true)}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: "11.5px", padding: "3px 8px" }}
            >
              ✓ Select All
            </button>
            <button
              type="button"
              onClick={() => handleSelectAll(false)}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: "11.5px", padding: "3px 8px" }}
            >
              ✕ Deselect All
            </button>
          </div>
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Decision</th>
                <th>Code</th>
                <th>Extracted Competency</th>
                <th>Dimension</th>
                <th>Self-Assessed Rating</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((s, idx) => {
                const skillState = decisions[idx];
                const isAccepted = skillState === true;
                const isExcluded = skillState === "excluded";
                return (
                  <tr
                    key={idx}
                    style={{
                      opacity: isExcluded ? 0.45 : 1,
                      background: isAccepted ? "#f0fdf4" : undefined,
                      transition: "all 0.15s ease",
                    }}
                  >
                    <td>
                      <div style={{ display: "flex", gap: "4px" }}>
                        <button
                          type="button"
                          onClick={() => handleToggle(idx, true)}
                          title="Accept skill for import"
                          className="btn btn-sm"
                          style={{
                            padding: "3px 9px",
                            fontSize: "12px",
                            fontWeight: "800",
                            background: isAccepted ? "#16a34a" : "#f8fafc",
                            color: isAccepted ? "#ffffff" : "#16a34a",
                            border: isAccepted ? "1px solid #15803d" : "1px solid #bbf7d0",
                          }}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(idx, "excluded")}
                          title="Reject / Exclude skill from import"
                          className="btn btn-sm"
                          style={{
                            padding: "3px 9px",
                            fontSize: "12px",
                            fontWeight: "800",
                            background: isExcluded ? "#dc2626" : "#f8fafc",
                            color: isExcluded ? "#ffffff" : "#64748b",
                            border: isExcluded ? "1px solid #b91c1c" : "1px solid #e2e8f0",
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </td>
                    <td>
                      <code>{s.code}</code>
                    </td>
                    <td>
                      <strong>{s.name}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${s.dimension === "FUNCTIONAL" ? "badge-functional" : s.dimension === "DOMAIN" ? "badge-domain" : "badge-tech"}`}
                      >
                        {s.dimension}
                      </span>
                    </td>
                    <td>
                      <select
                        className="form-control"
                        value={getRating(s, idx)}
                        onChange={(e) =>
                          setRatingOverrides((prev) => ({
                            ...prev,
                            [idx]: e.target.value,
                          }))
                        }
                        disabled={!isAccepted || imported}
                        style={{
                          padding: "4px 8px",
                          fontSize: "12px",
                          minWidth: "140px",
                        }}
                      >
                        {RATING_OPTIONS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl} ({RATING_EXP_LABELS[lvl]})
                          </option>
                        ))}
                      </select>
                      <div
                        style={{
                          fontSize: "10.5px",
                          color: "#64748b",
                          marginTop: "3px",
                        }}
                      >
                        {ratingOverrides[idx]
                          ? `Selected: ${RATING_EXP_LABELS[ratingOverrides[idx]]}`
                          : s.detectedYears > 0
                            ? `from ${s.detectedYears} yrs project exp`
                            : "0 yrs experience (Zero)"}
                      </div>
                    </td>
                    <td>
                      {isAccepted ? (
                        <button
                          type="button"
                          onClick={() => !imported && handleApply()}
                          className="badge badge-pending"
                          style={{
                            color: "#15803d",
                            background: "#dcfce7",
                            border: "1px solid #86efac",
                            cursor: imported ? "default" : "pointer",
                          }}
                          title="Click to apply selected items to profile"
                        >
                          ✓ Click to apply
                        </button>
                      ) : isExcluded ? (
                        <span className="badge badge-rejected">✕ Excluded</span>
                      ) : (
                        <span style={{ color: "#94a3b8", fontSize: "12px" }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
