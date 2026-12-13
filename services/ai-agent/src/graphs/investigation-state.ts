import { Annotation } from '@langchain/langgraph';

// Standardized result returned by each infrastructure tool.
export type ToolEvidence = {
  status: 'success' | 'error';
  result?: unknown;
  error?: string;
};

export type InvestigationEvidence = {
  pods?: ToolEvidence;
  prometheusQuery?: ToolEvidence;
  alerts?: ToolEvidence;
  targets?: ToolEvidence;
};

export type EvidenceAssessment = {
  sufficient: boolean;
  rationale: string;
  missingEvidence: string[];
  recommendedFollowUps: string[];
};

export const InvestigationState = Annotation.Root({
  // Original request from the user
  question: Annotation<string>(),

  // Structured results collected from infrastructure tools
  evidence: Annotation<InvestigationEvidence>({
    reducer: (_, update) => update,
    default: () => ({}),
  }),

  // AI assessment of whether collected evidence is sufficient
  evidenceAssessment: Annotation<EvidenceAssessment>({
    reducer: (_, update) => update,
    default: () => ({
      sufficient: false,
      rationale: 'Evidence has not yet been assessed.',
      missingEvidence: [],
      recommendedFollowUps: [],
    }),
  }),

  // AI interpretation of the collected evidence
  analysis: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),

  // Final structured investigation report
  report: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),
});
