import { useState } from "react";
import ManualEntryForm from "./ManualEntryForm";
import EmploymentHistoryCard from "./EmploymentHistoryCard";

export default function ProfileSetup({ profile, onSaveProfile, onNavigate }) {
  const [subTab, setSubTab] = useState("personal");
  const [savedMsg, setSavedMsg] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [draftEmployments, setDraftEmployments] = useState(null);
  const employments = draftEmployments ?? (Array.isArray(profile?.employment_history) ? profile.employment_history : []);

  const updateEmployments = (updater) => {
    setDraftEmployments((prev) => updater(prev ?? (Array.isArray(profile?.employment_history) ? profile.employment_history : [])));
  };

  const handleEmploymentChange = (index, field, value) => {
    updateEmployments((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleAddAnother = () => {
    updateEmployments((prev) => [
      ...prev,
      { id: Date.now(), company: "", role: "", startDate: "", endDate: "" },
    ]);
  };

  const handleRemoveEmployment = (index) => {
    updateEmployments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveEmployment = (e) => {
    e.preventDefault();
    const today = new Date().toISOString().split("T")[0];
    for (let i = 0; i < employments.length; i++) {
      const emp = employments[i];
      const label = `History #${i + 1}${emp.company ? ` (${emp.company})` : ""}`;
      if (emp.startDate && emp.startDate > today) {
        setHistoryError(`${label}: Start Date cannot be after today (${today}).`);
        return;
      }
      if (emp.endDate && emp.endDate > today) {
        setHistoryError(`${label}: End Date cannot be after today (${today}).`);
        return;
      }
      if (emp.startDate && emp.endDate && emp.endDate < emp.startDate) {
        setHistoryError(`${label}: End Date cannot be before Start Date (${emp.startDate}).`);
        return;
      }
    }
    setHistoryError("");
    setDraftEmployments(null);
    onSaveProfile({
      ...profile,
      employment_history: employments,
    });
    setSavedMsg("Employee history saved successfully!");
    setTimeout(() => setSavedMsg(""), 4000);
  };

  const handleSaveManual = (form) => {
    onSaveProfile({
      ...profile,
      ...form,
      user: {
        ...profile?.user,
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email,
      },
    });
    setSavedMsg("Personal details saved successfully!");
    setTimeout(() => setSavedMsg(""), 4000);
  };

  const tabStyle = (tabKey) => ({
    padding: "12px 4px",
    background: "none",
    border: "none",
    borderBottom:
      subTab === tabKey ? "2.5px solid #2563eb" : "2.5px solid transparent",
    marginBottom: "-1px",
    color: subTab === tabKey ? "#2563eb" : "#64748b",
    fontWeight: subTab === tabKey ? "700" : "600",
    fontSize: "13.5px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "6px",
  });

  return (
    <div>
      <div
        style={{
          display: "flex",
          gap: "32px",
          borderBottom: "1px solid #e2e8f0",
          marginBottom: "24px",
          background: "#f8fafc",
          padding: "0 8px",
        }}
      >
        <button
          type="button"
          onClick={() => {
            setSubTab("upload");
            if (onNavigate) onNavigate("resume-upload");
          }}
          style={tabStyle("upload")}
        >
          <span>📤</span> Upload Resume
        </button>

        <button
          type="button"
          onClick={() => setSubTab("manual")}
          style={tabStyle("manual")}
        >
          <span>👤</span> Personal Info
        </button>

        <button
          type="button"
          onClick={() => setSubTab("personal")}
          style={tabStyle("personal")}
        >
          <span>📝</span> Employee History
        </button>
      </div>

      {savedMsg && (
        <div
          className="alert alert-success"
          style={{
            marginBottom: "16px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span>✅</span> <strong>{savedMsg}</strong>
        </div>
      )}

      {subTab === "personal" && (
        <EmploymentHistoryCard
          profile={profile}
          employments={employments}
          onChange={handleEmploymentChange}
          onAdd={handleAddAnother}
          onRemove={handleRemoveEmployment}
          onSave={handleSaveEmployment}
          errorMsg={historyError}
        />
      )}

      {subTab === "manual" && (
        <ManualEntryForm
          key={`${profile?.id || profile?.employee_id || "manual"}-${profile?.user?.first_name || ""}-${profile?.summary || ""}`}
          profile={profile}
          onSave={handleSaveManual}
        />
      )}
    </div>
  );
}
