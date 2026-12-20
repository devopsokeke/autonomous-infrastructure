import { END, START, StateGraph } from '@langchain/langgraph';

import type { DynamicStructuredTool } from '@langchain/core/tools';
import type { BaseCheckpointSaver } from '@langchain/langgraph-checkpoint';

import {
  InvestigationState,
  type ToolEvidence,
  type EvidenceAssessment,
  type FollowUpRequest,
  type InvestigationEvidence,
} from './investigation-state.js';

type InvestigationModel = {
  invoke: (
    messages: Array<{
      role: 'system' | 'user';
      content: string;
    }>,
  ) => Promise<{ content: unknown }>;
};

const MAX_FOLLOW_UP_ROUNDS = 2;
const MAX_FOLLOW_UP_REQUESTS_PER_ROUND = 3;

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function hasExactKeys(
  value: Record<string, unknown>,
  allowedKeys: string[],
): boolean {
  return Object.keys(value).every((key) => allowedKeys.includes(key));
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'string')
  );
}

export function parseFollowUpRequest(value: unknown): FollowUpRequest {
  if (!isRecord(value)) {
    throw new Error('Follow-up request must be an object.');
  }

  if (
    typeof value.reason !== 'string' ||
    !value.reason.trim() ||
    value.reason.length > 500
  ) {
    throw new Error('Follow-up request has an invalid reason.');
  }

  if (!isRecord(value.args)) {
    throw new Error('Follow-up request arguments must be an object.');
  }

  const args = value.args;

  switch (value.tool) {
    case 'list_pods': {
      if (!hasExactKeys(value, ['tool', 'args', 'reason'])) {
        throw new Error('list_pods request contains unsupported fields.');
      }

      if (!hasExactKeys(args, ['namespace'])) {
        throw new Error('list_pods contains unsupported arguments.');
      }

      if (
        args.namespace !== undefined &&
        (typeof args.namespace !== 'string' || !args.namespace.trim())
      ) {
        throw new Error('list_pods namespace must be a non-empty string.');
      }

      return {
        tool: 'list_pods',
        args: args.namespace === undefined
          ? {}
          : { namespace: args.namespace as string },
        reason: value.reason,
      };
    }

    case 'prometheus_query': {
      if (!hasExactKeys(value, ['tool', 'args', 'reason'])) {
        throw new Error(
          'prometheus_query request contains unsupported fields.',
        );
      }

      if (
        !hasExactKeys(args, ['query']) ||
        typeof args.query !== 'string' ||
        args.query.trim().length === 0 ||
        args.query.length > 2000
      ) {
        throw new Error('prometheus_query has invalid query arguments.');
      }

      return {
        tool: 'prometheus_query',
        args: { query: args.query },
        reason: value.reason,
      };
    }

    case 'prometheus_alerts': {
      if (!hasExactKeys(value, ['tool', 'args', 'reason'])) {
        throw new Error(
          'prometheus_alerts request contains unsupported fields.',
        );
      }

      if (!hasExactKeys(args, ['state', 'severity'])) {
        throw new Error(
          'prometheus_alerts contains unsupported arguments.',
        );
      }

      if (
        args.state !== undefined &&
        args.state !== 'firing' &&
        args.state !== 'pending'
      ) {
        throw new Error('prometheus_alerts has an invalid state.');
      }

      if (
        args.severity !== undefined &&
        !['critical', 'warning', 'info', 'none'].includes(
          args.severity as string,
        )
      ) {
        throw new Error('prometheus_alerts has an invalid severity.');
      }

      return {
        tool: 'prometheus_alerts',
        args: {
          ...(args.state !== undefined
            ? { state: args.state as 'firing' | 'pending' }
            : {}),
          ...(args.severity !== undefined
            ? {
                severity: args.severity as
                  | 'critical'
                  | 'warning'
                  | 'info'
                  | 'none',
              }
            : {}),
        },
        reason: value.reason,
      };
    }

    case 'prometheus_targets': {
      if (!hasExactKeys(value, ['tool', 'args', 'reason'])) {
        throw new Error(
          'prometheus_targets request contains unsupported fields.',
        );
      }

      if (
        !hasExactKeys(args, ['health']) ||
        (args.health !== undefined &&
          !['up', 'down', 'unknown'].includes(args.health as string))
      ) {
        throw new Error('prometheus_targets has invalid health arguments.');
      }

      return {
        tool: 'prometheus_targets',
        args: args.health === undefined
          ? {}
          : {
              health: args.health as 'up' | 'down' | 'unknown',
            },
        reason: value.reason,
      };
    }

    default:
      throw new Error('Follow-up request contains an unsupported tool.');
  }
}

function parseEvidenceAssessment(content: unknown): EvidenceAssessment {
  const responseText = getMessageText(content).trim();

  const jsonText = responseText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const parsed: unknown = JSON.parse(jsonText);

  if (!isRecord(parsed)) {
    throw new Error('Evidence assessment must be a JSON object.');
  }

  if (
    typeof parsed.sufficient !== 'boolean' ||
    typeof parsed.rationale !== 'string' ||
    !parsed.rationale.trim() ||
    !isStringArray(parsed.missingEvidence) ||
    !Array.isArray(parsed.recommendedFollowUps)
  ) {
    throw new Error('Evidence assessment has an invalid structure.');
  }

  const recommendedFollowUps = parsed.recommendedFollowUps.map(
    parseFollowUpRequest,
  );

  return {
    sufficient: parsed.sufficient,
    rationale: parsed.rationale,
    missingEvidence: parsed.missingEvidence,
    recommendedFollowUps,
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

type FollowUpExecutionPlan = {
  request: FollowUpRequest;
  toolSuffix: string;
  evidenceKey: keyof InvestigationEvidence;
};

function createFollowUpExecutionPlan(
  requests: FollowUpRequest[],
): FollowUpExecutionPlan[] {
  return requests
    .slice(0, MAX_FOLLOW_UP_REQUESTS_PER_ROUND)
    .map((request) => {
      switch (request.tool) {
        case 'list_pods':
          return {
            request,
            toolSuffix: 'list_pods',
            evidenceKey: 'pods',
          };

        case 'prometheus_query':
          return {
            request,
            toolSuffix: 'prometheus_query',
            evidenceKey: 'prometheusQuery',
          };

        case 'prometheus_alerts':
          return {
            request,
            toolSuffix: 'prometheus_alerts',
            evidenceKey: 'alerts',
          };

        case 'prometheus_targets':
          return {
            request,
            toolSuffix: 'prometheus_targets',
            evidenceKey: 'targets',
          };
      }
    });
}


// Execute validated, bounded read-only follow-up investigations.
function executeFollowUps(tools: DynamicStructuredTool[]) {
  return async (state: typeof InvestigationState.State) => {
    const nextRound = state.followUpRound + 1;

    // Enforce the round limit independently of model recommendations.
    if (nextRound > MAX_FOLLOW_UP_ROUNDS) {
      console.log('Follow-up round limit reached.');
      return {};
    }

    const plans = createFollowUpExecutionPlan(
      state.evidenceAssessment.recommendedFollowUps,
    );

    if (plans.length === 0) {
      console.log('No follow-up investigations to execute.');
      return {};
    }

    console.log(`\n===== FOLLOW-UP ROUND ${nextRound} =====`);
    console.log(`Executing ${plans.length} follow-up request(s).`);

    // Promise.all preserves request order in the returned results.
    const results = await Promise.all(
      plans.map(async (plan) => {
        console.log(`Executing: ${plan.toolSuffix}`);
        console.log(`Reason: ${plan.request.reason}`);

        const outcome = await invokeReadOnlyTool(
          tools,
          plan.toolSuffix,
          plan.request.args,
        );

        return { plan, outcome };
      }),
    );

    const evidenceUpdates: Partial<InvestigationEvidence> = {};

    const historyEntries = results.map(({ plan, outcome }) => {
      evidenceUpdates[plan.evidenceKey] = outcome;

      return {
        round: nextRound,
        request: plan.request,
        evidenceKey: plan.evidenceKey,
        outcome,
      };
    });

    const successful = results.filter(
      ({ outcome }) => outcome.status === 'success',
    ).length;

    console.log('\n===== FOLLOW-UP SUMMARY =====');
    console.log(`Round: ${nextRound}`);
    console.log(`Executed: ${results.length}`);
    console.log(`Successful: ${successful}`);
    console.log(`Failed: ${results.length - successful}`);

    return {
      evidence: evidenceUpdates,
      followUpRound: nextRound,
      followUpHistory: historyEntries,
    };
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
- Only recommend these tools:
  list_pods, prometheus_query, prometheus_alerts, prometheus_targets.
- Follow the exact argument schemas provided for each tool.
- Do not include unsupported argument fields.
- Do not recommend infrastructure changes or write operations.
- Return an empty recommendedFollowUps array when no useful
  read-only follow-up is available.
- Review previous follow-up requests and their outcomes before
  recommending additional investigations.
- Avoid repeating an identical request when its previous outcome
  already provides the required information.
- If a previous request failed, recommend retrying it only when
  there is a reasonable justification.
- Consider whether previous follow-up results have addressed
  the identified missing evidence.

Return ONLY a valid JSON object using this exact structure:
{
  "sufficient": false,
  "rationale": "Explanation of the decision",
  "missingEvidence": ["Specific missing evidence"],
  "recommendedFollowUps": [
    {
      "tool": "list_pods",
      "args": {
        "namespace": "monitoring"
      },
      "reason": "Inspect pods in the affected namespace."
    }
  ]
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

Previous follow-up investigation history:
${JSON.stringify(state.followUpHistory, null, 2)}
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
  checkpointer?: BaseCheckpointSaver,
) {
  const graph = new StateGraph(InvestigationState)
    .addNode('collect_evidence', collectEvidence(tools))
    .addNode('validate_evidence', validateEvidenceNode())
    .addNode('assess_evidence', assessEvidence(model))
    .addNode('execute_follow_ups', executeFollowUps(tools))
    .addNode('analyze_evidence', analyzeEvidence(model))
    .addNode('generate_report', generateReport(model))
    .addEdge(START, 'collect_evidence')
    .addEdge('collect_evidence', 'validate_evidence')
    .addEdge('validate_evidence', 'assess_evidence')
    .addConditionalEdges('assess_evidence', routeAfterAssessment)
    .addEdge('execute_follow_ups', 'validate_evidence')
    .addEdge('analyze_evidence', 'generate_report')
    .addEdge('generate_report', END);

    return graph.compile({ checkpointer });
}

// Decide the next node based on evidence sufficiency and follow-up limits.
function routeAfterAssessment(
  state: typeof InvestigationState.State,
): 'analyze_evidence' | 'execute_follow_ups' | 'generate_report' {
  if (state.evidenceAssessment.sufficient) {
    console.log('Routing: evidence is sufficient.');
    return 'analyze_evidence';
  }

  if (
    state.followUpRound < MAX_FOLLOW_UP_ROUNDS &&
    state.evidenceAssessment.recommendedFollowUps.length > 0
  ) {
    console.log('Routing: evidence is insufficient. Executing follow-ups.');
    return 'execute_follow_ups';
  }

  if (state.followUpRound >= MAX_FOLLOW_UP_ROUNDS) {
    console.log('Routing: maximum follow-up rounds reached.');
  } else {
    console.log('Routing: no useful follow-up investigations available.');
  }

  return 'generate_report';
}
