// Standard Target Career Profiles and their benchmark requirements (ENG-O13)
export const TARGET_CAREER_PROFILES = [
  {
    id: 'fullstack-senior',
    title: 'Senior Full-Stack Engineer',
    department: 'Software Engineering',
    experienceTarget: '4–7 Years',
    minYears: 4,
    description: 'Autonomous end-to-end delivery of complex web applications, microservices, and databases.',
    requirements: [
      { skillCode: 'TEC-PY-001', skillName: 'Python', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-DJ-001', skillName: 'Django', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-RC-001', skillName: 'React.js', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-PG-001', skillName: 'PostgreSQL', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
      { skillCode: 'TEC-DK-001', skillName: 'Docker', minRating: 'INTERMEDIATE', minYears: 1, isCore: false },
      { skillCode: 'TEC-MS-001', skillName: 'REST APIs & Microservices', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-CI-001', skillName: 'CI/CD & GitHub Actions', minRating: 'INTERMEDIATE', minYears: 1, isCore: false },
      { skillCode: 'FUN-IC-001', skillName: 'Individual Contributor', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
    ]
  },
  {
    id: 'cloud-devops',
    title: 'Cloud Platform & DevOps Architect',
    department: 'Cloud & Infrastructure',
    experienceTarget: '5–8 Years',
    minYears: 5,
    description: 'Design and automated deployment of resilient cloud clusters, container platforms, and CI/CD pipelines.',
    requirements: [
      { skillCode: 'TEC-K8-001', skillName: 'Kubernetes', minRating: 'EXPERT', minYears: 4, isCore: true },
      { skillCode: 'TEC-DK-001', skillName: 'Docker', minRating: 'EXPERT', minYears: 4, isCore: true },
      { skillCode: 'TEC-AWS-001', skillName: 'AWS Cloud', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-CI-001', skillName: 'CI/CD & GitHub Actions', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-LX-001', skillName: 'Linux & Bash Scripting', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
      { skillCode: 'TEC-PY-001', skillName: 'Python', minRating: 'INTERMEDIATE', minYears: 1, isCore: false },
      { skillCode: 'FUN-TC-001', skillName: 'Technology Lead', minRating: 'INTERMEDIATE', minYears: 1, isCore: false },
    ]
  },
  {
    id: 'backend-distributed',
    title: 'Senior Backend & Distributed Systems Specialist',
    department: 'Core Architecture',
    experienceTarget: '5–8 Years',
    minYears: 5,
    description: 'High-throughput event streaming, distributed caching, database indexing, and low-latency API design.',
    requirements: [
      { skillCode: 'TEC-PY-001', skillName: 'Python', minRating: 'EXPERT', minYears: 4, isCore: true },
      { skillCode: 'TEC-FA-001', skillName: 'FastAPI', minRating: 'EXPERT', minYears: 4, isCore: true },
      { skillCode: 'TEC-KF-001', skillName: 'Apache Kafka', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-RD-001', skillName: 'Redis & Caching', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
      { skillCode: 'TEC-PG-001', skillName: 'PostgreSQL', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
      { skillCode: 'TEC-MS-001', skillName: 'REST APIs & Microservices', minRating: 'EXPERT', minYears: 4, isCore: true },
      { skillCode: 'FUN-AR-001', skillName: 'Solution Architect', minRating: 'INTERMEDIATE', minYears: 1, isCore: false },
    ]
  },
  {
    id: 'squad-lead',
    title: 'Agile Squad Lead / Tech Delivery Lead',
    department: 'Engineering Delivery',
    experienceTarget: '6+ Years',
    minYears: 6,
    description: 'Cross-functional engineering leadership, technical design authority, and Agile sprint execution.',
    requirements: [
      { skillCode: 'FUN-TL-001', skillName: 'Team Lead', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'FUN-SM-001', skillName: 'Scrum Master & Agile', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'FUN-TC-001', skillName: 'Technology Lead', minRating: 'ADVANCED', minYears: 2.5, isCore: true },
      { skillCode: 'TEC-MS-001', skillName: 'REST APIs & Microservices', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
      { skillCode: 'FUN-TP-001', skillName: 'Technical Program Manager', minRating: 'INTERMEDIATE', minYears: 1, isCore: false },
      { skillCode: 'DOM-FS-001', skillName: 'Financial Services & Fintech', minRating: 'ADVANCED', minYears: 2.5, isCore: false },
    ]
  }
]

export const RATING_LEVELS = {
  ZERO: 0,
  TRAINED: 1,
  BEGINNER: 2,
  INTERMEDIATE: 3,
  ADVANCED: 4,
  EXPERT: 5
}
