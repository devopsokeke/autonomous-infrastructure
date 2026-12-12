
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

export const InvestigationState = Annotation.Root({
  // Original request from the user
  question: Annotation<string>(),

  // Structured results collected from infrastructure tools
  evidence: Annotation<InvestigationEvidence>({
    reducer: (_, update) => update,
    default: () => ({}),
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
