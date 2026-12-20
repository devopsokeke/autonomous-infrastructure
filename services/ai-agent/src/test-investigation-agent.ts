import { AIPInvestigationAgent } from './agents/investigation-agent.js';

async function main(): Promise<void> {
  const agent = new AIPInvestigationAgent();

  try {
    console.log('\n===== AIP INVESTIGATION AGENT TEST =====');

    await agent.connect();

    const question = `
Investigate the current health of the kind-aip-cluster Kubernetes environment.

Review:
1. Kubernetes pod readiness and restart counts.
2. Prometheus firing and pending alerts.
3. Prometheus scrape target health.

Identify confirmed issues, distinguish scrape failures from actual
component failures, and recommend further read-only investigations.

Do not make any infrastructure changes.
`;

    console.log('\n===== INVESTIGATION REQUEST =====');
    console.log(question);

    const threadId = 'aip-kind-cluster-health-test';

    const report = await agent.investigate(question, threadId);

    console.log('\n===== INVESTIGATION REPORT =====');
    console.log(report);

    console.log('\n===== INVESTIGATION COMPLETED =====');
  } catch (error) {
    console.error('\nInvestigation failed:', error);
    process.exitCode = 1;
  } finally {
    await agent.close();
  }
}

main();
