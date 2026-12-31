import { useMemo, useState } from "react";
import { ADJACENCY_RULES } from "./adjacencyRulesData";

export default function AdjacentSkills({
  competencies = [],
  projects = [],
  onAddOrUpdateRating,
}) {
  const [addedIds, setAddedIds] = useState(new Set());
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const existingSkillNames = useMemo(() => {
    const set = new Set();
    competencies.forEach((c) => {
      if (c.skill?.name) set.add(c.skill.name.toLowerCase());
      if (c.skill_name) set.add(c.skill_name.toLowerCase());
    });
    projects.forEach((p) => {
      const techs = (p.technology_stack || "")
        .toLowerCase()
        .split(",")
        .map((t) => t.trim());
      techs.forEach((t) => set.add(t));
    });
    return set;
  }, [competencies, projects]);

  const recommendations = useMemo(() => {
    const list = [];
    ADJACENCY_RULES.forEach((rule) => {
      const hasBase = rule.triggerPatterns.some((pattern) =>
        existingSkillNames.has(pattern),
      );
      if (hasBase) {
        rule.adjacentSkills.forEach((adj) => {
          const alreadyHas = existingSkillNames.has(adj.name.toLowerCase());
          list.push({
            ...adj,
            sourceSkill: rule.triggerSkill,
            alreadyRated: alreadyHas,
          });
        });
      }
    });
    return list;
  }, [existingSkillNames]);

  const categories = useMemo(() => {
    const cats = new Set(recommendations.map((r) => r.category));
    return ["ALL", ...Array.from(cats)];
  }, [recommendations]);

  const filtered = useMemo(() => {
    if (selectedCategory === "ALL") return recommendations;
    return recommendations.filter((r) => r.category === selectedCategory);
  }, [recommendations, selectedCategory]);

  const handleAddAdjacent = (adj) => {
    if (onAddOrUpdateRating) {
      onAddOrUpdateRating({
        skill: {
          name: adj.name,
          skill_code: adj.code,
          dimension: adj.dimension,
        },
        skill_id: adj.code,
        self_assessed_rating: "BEGINNER",
        validation_status: "PENDING",
      });
    }
    setAddedIds((prev) => new Set([...prev, adj.id]));
  };

  return (
    <div>
      <div
        className="card"
        style={{
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          background: "#ffffff",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
          padding: "24px 28px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "16px",
            marginBottom: "20px",
            paddingBottom: "14px",
            borderBottom: "1px solid #f1f5f9",
          }}
        >
          <div>
            <h2
              style={{
                fontSize: "16.5px",
                fontWeight: "800",
                color: "#0f172a",
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>🔄</span> Adjacent & Transferable Skills Radar
            </h2>
            <p
              style={{
                fontSize: "12.5px",
                color: "#64748b",
                margin: "3px 0 0 0",
              }}
            >
              Discover adjacent technologies transferable from your current tech
              stack and project history (ENG-O14).
            </p>
          </div>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  fontSize: "11.5px",
                  fontWeight: "700",
                  padding: "4px 10px",
                  borderRadius: "99px",
                  border: "1px solid",
                  borderColor: selectedCategory === cat ? "#2563eb" : "#cbd5e1",
                  background: selectedCategory === cat ? "#eff6ff" : "#ffffff",
                  color: selectedCategory === cat ? "#1d4ed8" : "#475569",
                  cursor: "pointer",
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filtered.length > 0 ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
              gap: "16px",
            }}
          >
            {filtered.map((adj) => {
              const isAdded = addedIds.has(adj.id) || adj.alreadyRated;
              return (
                <div
                  key={adj.id}
                  style={{
                    padding: "18px 20px",
                    borderRadius: "10px",
                    border: "1.5px solid #e2e8f0",
                    background: "#ffffff",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "8px",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: "14.5px",
                            fontWeight: "800",
                            color: "#0f172a",
                          }}
                        >
                          {adj.name}
                        </div>
                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "#64748b",
                            marginTop: "2px",
                          }}
                        >
                          <code>{adj.code}</code> · {adj.category}
                        </div>
                      </div>
                      <span
                        className="badge"
                        style={{
                          background: "#ecfdf5",
                          color: "#059669",
                          border: "1px solid #a7f3d0",
                          fontSize: "11px",
                          fontWeight: "800",
                        }}
                      >
                        ⚡ {adj.transferability}% Transferable
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: "12px",
                        color: "#2563eb",
                        fontWeight: "600",
                        marginTop: "8px",
                      }}
                    >
                      Transferable from: <strong>{adj.sourceSkill}</strong>
                    </div>

                    <p
                      style={{
                        fontSize: "12.5px",
                        color: "#334155",
                        lineHeight: "1.5",
                        marginTop: "8px",
                        marginBottom: "12px",
                      }}
                    >
                      {adj.rationale}
                    </p>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: "12px",
                      borderTop: "1px solid #f1f5f9",
                    }}
                  >
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() => handleAddAdjacent(adj)}
                      className={
                        isAdded
                          ? "btn btn-secondary btn-sm"
                          : "btn btn-primary btn-sm"
                      }
                      style={{ fontSize: "12px", padding: "4px 10px" }}
                    >
                      {isAdded ? "✓ Added to Skills" : "+ Add to Profile"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            style={{
              textAlign: "center",
              padding: "36px 20px",
              color: "#64748b",
            }}
          >
            <div style={{ fontSize: "36px", marginBottom: "8px" }}>🎯</div>
            <h4
              style={{
                fontSize: "15px",
                color: "#334155",
                marginBottom: "4px",
              }}
            >
              Log More Projects & Skills
            </h4>
            <p style={{ fontSize: "13px", margin: 0 }}>
              Add more technologies to your project portfolio (e.g. Docker,
              Python, AWS) to unlock adjacent skill recommendations.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
