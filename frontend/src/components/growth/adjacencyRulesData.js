// Transferable & Adjacent Skills Graph (ENG-O14)
export const ADJACENCY_RULES = [
  {
    triggerSkill: 'Docker',
    triggerPatterns: ['docker', 'container'],
    adjacentSkills: [
      {
        id: 'adj-k8s',
        name: 'Kubernetes',
        code: 'TEC-K8-001',
        dimension: 'TECHNICAL',
        transferability: 90,
        effort: '1–2 Weeks',
        rationale: 'Deep container runtime expertise maps directly into Kubernetes pod orchestration and cluster scaling.',
        category: 'Cloud & DevOps'
      },
      {
        id: 'adj-helm',
        name: 'Helm Package Manager',
        code: 'TEC-HL-001',
        dimension: 'TECHNICAL',
        transferability: 85,
        effort: '1 Week',
        rationale: 'Templating container deployments into reusable enterprise Kubernetes packages.',
        category: 'Cloud & DevOps'
      }
    ]
  },
  {
    triggerSkill: 'Apache Kafka',
    triggerPatterns: ['kafka', 'event streaming'],
    adjacentSkills: [
      {
        id: 'adj-flink',
        name: 'Apache Flink',
        code: 'TEC-FL-001',
        dimension: 'TECHNICAL',
        transferability: 85,
        effort: '2–3 Weeks',
        rationale: 'Real-time stateful stream processing transferable from Kafka consumer/producer event pipelines.',
        category: 'Data & Streaming'
      },
      {
        id: 'adj-rabbitmq',
        name: 'RabbitMQ',
        code: 'TEC-RM-001',
        dimension: 'TECHNICAL',
        transferability: 80,
        effort: '1 Week',
        rationale: 'AMQP protocol messaging patterns transferable from Kafka pub-sub architecture.',
        category: 'Data & Streaming'
      }
    ]
  },
  {
    triggerSkill: 'AWS Cloud',
    triggerPatterns: ['aws', 'amazon web services'],
    adjacentSkills: [
      {
        id: 'adj-terraform',
        name: 'Terraform (IaC)',
        code: 'TEC-TF-001',
        dimension: 'TECHNICAL',
        transferability: 90,
        effort: '1–2 Weeks',
        rationale: 'Declarative Infrastructure as Code codifying existing AWS VPC, IAM, and ECS resource deployments.',
        category: 'Cloud & DevOps'
      },
      {
        id: 'adj-azure',
        name: 'Microsoft Azure Cloud',
        code: 'TEC-AZ-001',
        dimension: 'TECHNICAL',
        transferability: 85,
        effort: '2 Weeks',
        rationale: 'Enterprise cloud parity: AWS EC2/S3/RDS skills transfer directly to Azure VMs, Blob Storage, and SQL.',
        category: 'Cloud & DevOps'
      }
    ]
  },
  {
    triggerSkill: 'Python',
    triggerPatterns: ['python', 'django'],
    adjacentSkills: [
      {
        id: 'adj-fastapi',
        name: 'FastAPI',
        code: 'TEC-FA-001',
        dimension: 'TECHNICAL',
        transferability: 95,
        effort: '3–5 Days',
        rationale: 'High-performance async Python APIs leveraging Pydantic and OpenAPI standards you already understand.',
        category: 'Backend & APIs'
      },
      {
        id: 'adj-celery',
        name: 'Celery Distributed Tasks',
        code: 'TEC-CL-001',
        dimension: 'TECHNICAL',
        transferability: 85,
        effort: '1 Week',
        rationale: 'Asynchronous task queues and distributed execution for long-running background jobs in Python.',
        category: 'Backend & APIs'
      }
    ]
  },
  {
    triggerSkill: 'React.js',
    triggerPatterns: ['react', 'javascript'],
    adjacentSkills: [
      {
        id: 'adj-ts',
        name: 'TypeScript',
        code: 'TEC-TS-001',
        dimension: 'TECHNICAL',
        transferability: 85,
        effort: '1–2 Weeks',
        rationale: 'Type-safe component props, state generics, and contract safety for frontend codebases.',
        category: 'Frontend & UI'
      },
      {
        id: 'adj-next',
        name: 'Next.js (SSR / Full-Stack)',
        code: 'TEC-NX-001',
        dimension: 'TECHNICAL',
        transferability: 90,
        effort: '1 Week',
        rationale: 'Server-side rendering, API routes, and edge runtime directly extending React.js component architectures.',
        category: 'Frontend & UI'
      }
    ]
  }
]
