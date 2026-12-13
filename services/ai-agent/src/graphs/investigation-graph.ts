import { END, START, StateGraph } from '@langchain/langgraph';

import type { DynamicStructuredTool } from '@langchain/core/tools';

import {
  InvestigationState,
  type ToolEvidence,
  type EvidenceAssessment,
} from './investigation-state.js';

type InvestigationModel = {
  invoke: (
    messages: Array<{
      role: 'system' | 'user';
      content: string;
    }>,
  ) => Promise<{ content: unknown }>;
};

export type ToolResult = ToolEvidence;

export async function invokeReadOnlyTool(
  tools: DynamicStructuredTool[],
  toolSuffix: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const tool = tools.find((item) => item.name.endsWith(toolSuffix));

  if (!tool) {
    return {
      status: 'error',
      error: `MCP tool not found: ${toolSuffix}`,
    };
  }

  try {
    const result: unknown = await tool.invoke(args);

    // Detect MCP error responses returned without throwing.
    if (
      typeof result === 'object' &&
      result !== null &&
      'isError' in result &&
      result.isError === true
    ) {
      const errorContent = 'content' in result ? result.content : undefined;

      return {
        status: 'error',
        error: `MCP tool reported an error: ${JSON.stringify(errorContent)}`,
      };
    }

    // Detect empty responses.
    if (result === null || result === undefined || result === '') {
      return {
        status: 'error',
        error: 'MCP tool returned an empty response.',
      };
    }

    return {
      status: 'success',
      result,
    };
  } catch (error) {
    return {
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function getMessageText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .filter(
        (item): item is { type: string; text: string } =>
          typeof item === 'object' &&
          item !== null &&
          'type' in item &&
          item.type === 'text' &&
          'text' in item &&
          typeof item.text === 'string',
      )
      .map((item) => item.text)
      .join('\n');
  }

  return JSON.stringify(content, null, 2);
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

function parseEvidenceAssessment(content: unknown): EvidenceAssessment {
  const responseText = getMessageText(content).trim();

  const jsonText = responseText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const parsed: unknown = JSON.parse(jsonText);

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Evidence assessment must be a JSON object.');
  }

  const assessment = parsed as Record<string, unknown>;

  if (
    typeof assessment.sufficient !== 'boolean' ||
    typeof assessment.rationale !== 'string' ||
    !assessment.rationale.trim() ||
    !isStringArray(assessment.missingEvidence) ||
    !isStringArray(assessment.recommendedFollowUps)
  ) {
    throw new Error('Evidence assessment has an invalid structure.');
  }

  return {
    sufficient: assessment.sufficient,
    rationale: assessment.rationale,
    missingEvidence: assessment.missingEvidence,
    recommendedFollowUps: assessment.recommendedFollowUps,
  };
}

// Node 1: Collect evidence from all four read-only MCP tools.
function collectEvidence(tools: DynamicStructuredTool[]) {
  return async (_state: typeof InvestigationState.State) => {
    console.log('\n===== COLLECTING INFRASTRUCTURE EVIDENCE =====');

    const toolCalls = [
      { key: 'pods', name: 'list_pods', args: {} },
      {
        key: 'prometheusQuery',
        name: 'prometheus_query',
        args: { query: 'up' },
      },
      { key: 'alerts', name: 'prometheus_alerts', args: {} },
      { key: 'targets', name: 'prometheus_targets', args: {} },
    ];

    const results = await Promise.all(
      toolCalls.map(async (call) => {
        console.log(`Collecting: ${call.name}`);

        const result = await invokeReadOnlyTool(tools, call.name, call.args);

        return [call.key, result] as const;
      }),
    );

    const evidence = Object.fromEntries(results) as Record<
      string,
      ToolEvidence
    >;

    const successful = Object.values(evidence).filter(
      (item) => item.status === 'success',
    ).length;

    const failed = Object.values(evidence).filter(
      (item) => item.status === 'error',
    );

    console.log('\n===== EVIDENCE COLLECTION SUMMARY =====');
    console.log(`Total tools: ${Object.keys(evidence).length}`);
    console.log(`Successful: ${successful}`);
    console.log(`Failed: ${failed.length}`);

    if (failed.length > 0) {
      for (const [toolName, result] of Object.entries(evidence)) {
        if (result.status === 'error') {
          console.log(`Failed tool: ${toolName}`);
          console.log(`Error: ${result.error}`);
        }
      }
    }

    return { evidence };
  };
}

// Validate collected evidence before AI analysis.
export function validateEvidence(
  evidence: typeof InvestigationState.State.evidence,
): string[] {
  const errors: string[] = [];

  const expectedTools = [
    'pods',
    'prometheusQuery',
    'alerts',
    'targets',
  ] as const;

  for (const toolName of expectedTools) {
    const item = evidence[toolName];

    if (!item) {
      errors.push(`Missing evidence: ${toolName}`);
      continue;
    }

    if (item.status !== 'success' && item.status !== 'error') {
      errors.push(`Invalid evidence status: ${toolName}`);
      continue;
    }

    if (item.status === 'success') {
      if (
        item.result === null ||
        item.result === undefined ||
        item.result === ''
      ) {
        errors.push(`Successful evidence has no data: ${toolName}`);
      }
    }

    if (item.status === 'error' && !item.error?.trim()) {
      errors.push(`Failed evidence has no error details: ${toolName}`);
    }
  }

  return errors;
}

// Node 2: Validate evidence before AI analysis.
function validateEvidenceNode() {
  return async (state: typeof InvestigationState.State) => {
    console.log('\n===== VALIDATING COLLECTED EVIDENCE =====');

    const errors = validateEvidence(state.evidence);

    if (errors.length > 0) {
      console.log(`Evidence validation found ${errors.length} issue(s):`);

      for (const error of errors) {
        console.log(`- ${error}`);
      }
    } else {
      console.log('Evidence validation passed.');
    }

    return {};
  };
}

// Assess whether collected evidence is sufficient for the investigation.
function assessEvidence(model: InvestigationModel) {
  return async (state: typeof InvestigationState.State) => {
    console.log('\n===== ASSESSING EVIDENCE SUFFICIENCY =====');

    let evidenceAssessment: EvidenceAssessment;

    try {
      const response = await model.invoke([
        {
          role: 'system',
          content: `
You are the AIP Infrastructure Evidence Sufficiency Assessor.

Determine whether the collected evidence is sufficient to answer
the user's investigation question reliably.

Rules:
- Assess evidence against the actual investigation question.
- Check the status of every evidence item.
- Treat failed or missing evidence as unavailable.
- Do not assume that every failed tool makes the investigation insufficient.
- Missing evidence that is irrelevant to the question does not automatically
  make an investigation insufficient.
- Mark evidence sufficient only when the available evidence supports
  a reliable answer without unsupported assumptions.
- If evidence is insufficient, identify specific missing information.
- Recommend useful additional read-only investigations.
- Never recommend infrastructure changes or remediation actions.

Return ONLY a valid JSON object using this exact structure:

{
  "sufficient": false,
  "rationale": "Explanation of the decision",
  "missingEvidence": ["Specific missing evidence"],
  "recommendedFollowUps": ["Read-only follow-up investigation"]
}
          `,
        },
        {
          role: 'user',
          content: `
Investigation question:
${state.question}

Collected evidence:
${JSON.stringify(state.evidence, null, 2)}
          `,
        },
      ]);

      evidenceAssessment = parseEvidenceAssessment(response.content);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      evidenceAssessment = {
        sufficient: false,
        rationale: `Evidence assessment failed closed: ${reason}`,
        missingEvidence: [
          'A valid evidence sufficiency assessment could not be produced.',
        ],
        recommendedFollowUps: [],
      };
    }

    console.log(`Evidence sufficient: ${evidenceAssessment.sufficient}`);
    console.log(`Assessment: ${evidenceAssessment.rationale}`);

    return { evidenceAssessment };
  };
}

// Node 2: Analyse the collected infrastructure evidence.
function analyzeEvidence(model: InvestigationModel) {
  return async (state: typeof InvestigationState.State) => {
    console.log('\n===== ANALYSING INFRASTRUCTURE EVIDENCE =====');

    const response = await model.invoke([
      {
        role: 'system',
        content: `
You are the AIP Infrastructure Investigation Analyst.

Analyse only the supplied evidence.

Rules:
- Never invent infrastructure observations or metrics.
- Distinguish confirmed findings from hypotheses.
- Distinguish scrape failures from actual component failures.
- Treat restart counts as cumulative unless evidence establishes a time window.
- Identify missing or failed evidence collection.
- Do not claim to have changed infrastructure.
- Recommend read-only follow-up investigations.
- Check the status of every evidence item before interpreting its contents.
- Treat evidence with status "error" as unavailable, not as evidence of healthy or failed infrastructure.
- Explain which tool failed and include its error message when available.
- Never draw conclusions from missing or unavailable evidence.
- Base infrastructure health conclusions only on successfully collected evidence.
        `,
      },
      {
        role: 'user',
        content: `
Investigation request:
${state.question}

Collected infrastructure evidence:
${JSON.stringify(state.evidence, null, 2)}

Evidence sufficiency assessment:
${JSON.stringify(state.evidenceAssessment, null, 2)}

Provide a concise technical analysis with:
1. Confirmed findings.
2. Potential causes.
3. Evidence gaps.
4. Recommended next investigations.
        `,
      },
    ]);

    const analysis = getMessageText(response.content);

    console.log('Evidence analysis completed.');

    return { analysis };
  };
}

// Node 3: Generate the final investigation report.
function generateReport(model: InvestigationModel) {
  return async (state: typeof InvestigationState.State) => {
    console.log('\n===== GENERATING INVESTIGATION REPORT =====');

    const response = await model.invoke([
      {
        role: 'system',
        content: `
You are the AIP Infrastructure Investigation Reporter.

Produce an accurate, concise incident investigation report.

Use only the supplied evidence and analysis.
Do not introduce unsupported findings.
Clearly identify uncertainty and missing evidence.
Do not claim that any remediation was performed.

Use these sections:

## Investigation Summary
## Confirmed Findings
## Prometheus Alerts and Target Health
## Potential Causes
## Recommended Next Investigations
## Overall Assessment
        `,
      },
      {
        role: 'user',
        content: `
Original investigation request:
${state.question}

Collected evidence:
${JSON.stringify(state.evidence, null, 2)}

Investigation analysis:
${state.analysis}

Evidence sufficiency assessment:
${JSON.stringify(state.evidenceAssessment, null, 2)}

Generate the final report.
        `,
      },
    ]);

    const report = getMessageText(response.content);

    console.log('Investigation report generated.');

    return { report };
  };
}

// Build and compile the LangGraph workflow.
export function createInvestigationGraph(
  tools: DynamicStructuredTool[],
  model: InvestigationModel,
) {
  const graph = new StateGraph(InvestigationState)
    .addNode('collect_evidence', collectEvidence(tools))
    .addNode('validate_evidence', validateEvidenceNode())
    .addNode('assess_evidence', assessEvidence(model))
    .addNode('analyze_evidence', analyzeEvidence(model))
    .addNode('generate_report', generateReport(model))
    .addEdge(START, 'collect_evidence')
    .addEdge('collect_evidence', 'validate_evidence')
    .addEdge('validate_evidence', 'assess_evidence')
    .addConditionalEdges('assess_evidence', routeAfterAssessment)
    .addEdge('analyze_evidence', 'generate_report')
    .addEdge('generate_report', END);

  return graph.compile();
}

// Decide the next node based on evidence sufficiency.
function routeAfterAssessment(
  state: typeof InvestigationState.State,
): 'analyze_evidence' | 'generate_report' {
  if (state.evidenceAssessment.sufficient) {
    console.log('Routing: evidence is sufficient.');
    return 'analyze_evidence';
  }

  console.log('Routing: evidence is insufficient.');
  return 'generate_report';
}
