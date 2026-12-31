export default function EmploymentHistoryCard({
  profile = {},
  employments,
  onChange,
  onAdd,
  onRemove,
  onSave,
  errorMsg = "",
}) {
  const today = new Date().toISOString().split("T")[0];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* BOX 1: Current Employee & Role (Read-Only, Set by Admin) */}
      <div
        className="card"
        style={{
          borderRadius: "12px",
          border: "1px solid #dbeafe",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        }}
      >
        <div
          className="card-header"
          style={{
            padding: "16px 24px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <div
            className="card-title"
            style={{ fontSize: "15px", fontWeight: "800", color: "#0f172a" }}
          >
            <span>💼</span> Current Employee &amp; Role
          </div>
          <span
            className="badge"
            style={{
              background: "#eff6ff",
              color: "#1d4ed8",
              border: "1px solid #bfdbfe",
              fontSize: "11px",
              fontWeight: "700",
            }}
          >
            Set by Admin · Read-Only
          </span>
        </div>

        <div style={{ padding: "20px 24px" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "16px 20px",
            }}
          >
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                Designation
              </label>
              <input
                type="text"
                className="form-control"
                value={profile?.designation || "Not assigned"}
                readOnly
                disabled
                style={{ background: "#f1f5f9", color: "#334155", fontWeight: "600", cursor: "not-allowed" }}
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                Department
              </label>
              <input
                type="text"
                className="form-control"
                value={profile?.department || "Not assigned"}
                readOnly
                disabled
                style={{ background: "#f1f5f9", color: "#334155", fontWeight: "600", cursor: "not-allowed" }}
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                Role / Current Position
              </label>
              <input
                type="text"
                className="form-control"
                value={profile?.target_position || "Not assigned by Admin yet"}
                readOnly
                disabled
                style={{ background: "#f1f5f9", color: "#1d4ed8", fontWeight: "700", cursor: "not-allowed" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* BOX 2: Employee History (Editable & Persisted) */}
      <div
        className="card"
        style={{
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        }}
      >
        <div
          className="card-header"
          style={{
            padding: "16px 24px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            className="card-title"
            style={{ fontSize: "15px", fontWeight: "800", color: "#0f172a" }}
          >
            <span>🕘</span> Employee History
          </div>
          <span style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>
            {employments.length} {employments.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        <form onSubmit={onSave} style={{ padding: "24px" }}>
          {errorMsg && (
            <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", borderRadius: "8px", padding: "10px 14px", fontSize: "13px", fontWeight: "600", marginBottom: "16px" }}>
              ⚠️ {errorMsg}
            </div>
          )}
          {employments.length === 0 ? (
            <div style={{ textAlign: "center", padding: "20px", color: "#64748b", fontSize: "13px" }}>
              No previous employment history added yet. Click <strong>+ Add Another Employment</strong> below.
            </div>
          ) : (
            employments.map((emp, idx) => (
              <div
                key={emp.id || idx}
                style={{
                  marginBottom: idx < employments.length - 1 ? "22px" : "0",
                  paddingBottom: idx < employments.length - 1 ? "20px" : "0",
                  borderBottom: idx < employments.length - 1 ? "1px dashed #e2e8f0" : "none",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>
                    History #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove && onRemove(idx)}
                    className="btn btn-sm"
                    style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", padding: "2px 8px", fontSize: "11px", fontWeight: "700" }}
                  >
                    ✕ Remove
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "16px 20px",
                  }}
                >
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: "12.5px", fontWeight: "600", color: "#334155", marginBottom: "6px", display: "block" }}>
                      Company
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Accenture Solutions Pvt. Ltd."
                      value={emp.company || ""}
                      onChange={(e) => onChange(idx, "company", e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: "12.5px", fontWeight: "600", color: "#334155", marginBottom: "6px", display: "block" }}>
                      Role
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Software Engineer"
                      value={emp.role || ""}
                      onChange={(e) => onChange(idx, "role", e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: "12.5px", fontWeight: "600", color: "#334155", marginBottom: "6px", display: "block" }}>
                      Start Date
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      max={today}
                      value={emp.startDate || ""}
                      onChange={(e) => onChange(idx, "startDate", e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: "12.5px", fontWeight: "600", color: "#334155", marginBottom: "6px", display: "block" }}>
                      End Date (leave blank if current)
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      min={emp.startDate || undefined}
                      max={today}
                      value={emp.endDate || ""}
                      onChange={(e) => onChange(idx, "endDate", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "18px",
              marginTop: "22px",
              flexWrap: "wrap",
            }}
          >
            <button
              type="submit"
              className="btn btn-primary"
              style={{
                background: "#2563eb",
                padding: "9px 20px",
                fontWeight: "700",
                borderRadius: "7px",
              }}
            >
              Save Employee History
            </button>
            <button
              type="button"
              onClick={onAdd}
              style={{
                background: "none",
                border: "none",
                color: "#2563eb",
                fontWeight: "700",
                fontSize: "13.5px",
                cursor: "pointer",
              }}
            >
              + Add Another Employment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
