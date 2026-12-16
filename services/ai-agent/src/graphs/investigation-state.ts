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

// Validated read-only follow-up requests.
export type FollowUpRequest =
  | {
      tool: 'list_pods';
      args: { namespace?: string };
      reason: string;
    }
  | {
      tool: 'prometheus_query';
      args: { query: string };
      reason: string;
    }
  | {
      tool: 'prometheus_alerts';
      args: {
        state?: 'firing' | 'pending';
        severity?: 'critical' | 'warning' | 'info' | 'none';
      };
      reason: string;
    }
  | {
      tool: 'prometheus_targets';
      args: { health?: 'up' | 'down' | 'unknown' };
      reason: string;
    };

export type EvidenceAssessment = {
  sufficient: boolean;
  rationale: string;
  missingEvidence: string[];
  recommendedFollowUps: FollowUpRequest[];
};

export type FollowUpHistoryEntry = {
  round: number;
  request: FollowUpRequest;
  evidenceKey: keyof InvestigationEvidence;
  outcome: ToolEvidence;
};

export const InvestigationState = Annotation.Root({
  // Original request from the user
  question: Annotation<string>(),

  // Structured results collected from infrastructure tools
  evidence: Annotation<InvestigationEvidence>({
    reducer: (current, update) => ({
    ...current,
    ...update,
  }),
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

followUpRound: Annotation<number>({
  reducer: (_, update) => update,
  default: () => 0,
}),

followUpHistory: Annotation<FollowUpHistoryEntry[]>({
  reducer: (current, update) => [...current, ...update],
  default: () => [],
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
