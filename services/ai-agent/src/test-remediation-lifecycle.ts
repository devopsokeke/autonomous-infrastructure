import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { RemediationDatabase } from './db/remediation-database.js';

const tempDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'aip-remediation-lifecycle-'),
);

const database = new RemediationDatabase({
  databasePath: path.join(tempDir, 'audit.sqlite'),
  migrationPath: path.resolve(
    'src/db/migrations/001-remediation-schema.sql',
  ),
});

const db = database.db;

function timestamp(offsetMs = 0): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

function blocked(label: string, operation: () => unknown): void {
  assert.throws(operation);
  console.log(`PASS: blocked ${label}`);
}

function createProposal(id: string, hash: string): void {
  db.prepare(`
    INSERT INTO remediation_proposals (
      proposal_id, schema_version, action, cluster, namespace,
      deployment, current_replicas, desired_replicas, reason,
      evidence_json, proposed_risk, proposal_hash, created_at, expires_at
    ) VALUES (
      ?, '1.0', 'kubernetes.deployment.scale_up', 'kind-aip-cluster',
      'aip-remediation-lab', 'test-app', 1, 2, 'Test remediation',
      ?, 'low', ?, ?, ?
    )
  `).run(
    id,
    JSON.stringify([{ evidenceId: 'evidence-001', observedAt: timestamp(-30000) }]),
    hash,
    timestamp(),
    timestamp(1800000),
  );
}

function acceptPolicy(id: string): void {
  db.prepare(`
    UPDATE remediation_proposals
    SET status = 'pending_approval',
        policy_version = 'policy-v1',
        policy_risk = 'low'
    WHERE proposal_id = ?
  `).run(id);
}

function approve(id: string, hash: string): void {
  db.prepare(`
    INSERT INTO remediation_approvals (
      approval_id, proposal_id, proposal_hash, approver_id,
      decision, decided_at, expires_at, status
    ) VALUES (?, ?, ?, 'human-tester', 'approve', ?, ?, 'available')
  `).run(`approval-${id}`, id, hash, timestamp(-10000), timestamp(300000));
}

try {
  createProposal('proposal-001', 'a'.repeat(64));

  db.prepare(`
    INSERT INTO remediation_audit_events (
      event_id, proposal_id, proposal_hash, event_type,
      occurred_at, thread_id, actor_type, actor_id, outcome, details_json
    ) VALUES (
      'event-001', 'proposal-001', ?, 'proposal_created',
      ?, 'test-thread', 'system', 'aip-agent', 'success', '{}'
    )
  `).run('a'.repeat(64), timestamp());

  console.log('PASS: proposal creation and initial audit event');

  blocked('proposed -> executing', () =>
    db.prepare(`
      UPDATE remediation_proposals SET status = 'executing'
      WHERE proposal_id = 'proposal-001'
    `).run(),
  );

  acceptPolicy('proposal-001');

  blocked('policy version modification', () =>
    db.prepare(`
      UPDATE remediation_proposals SET policy_version = 'policy-v2'
      WHERE proposal_id = 'proposal-001'
    `).run(),
  );

  blocked('proposal snapshot modification', () =>
    db.prepare(`
      UPDATE remediation_proposals SET desired_replicas = 3
      WHERE proposal_id = 'proposal-001'
    `).run(),
  );

  approve('proposal-001', 'a'.repeat(64));
  console.log('PASS: human approval recorded');

  blocked('premature approval consumption', () =>
    db.prepare(`
      UPDATE remediation_approvals SET status = 'consumed',
      consumed_at = ? WHERE approval_id = 'approval-proposal-001'
    `).run(timestamp(-1000)),
  );

  // A proposal cannot be approved without a human approval record.
  createProposal('proposal-002', 'b'.repeat(64));
  acceptPolicy('proposal-002');

  blocked('approval without human decision', () =>
    db.prepare(`
      UPDATE remediation_proposals SET status = 'approved'
      WHERE proposal_id = 'proposal-002'
    `).run(),
  );

  // Complete the valid approval and execution lifecycle.
  db.prepare(`
    UPDATE remediation_proposals SET status = 'approved'
    WHERE proposal_id = 'proposal-001'
  `).run();

  db.prepare(`
    UPDATE remediation_approvals
    SET status = 'consumed', consumed_at = ?
    WHERE approval_id = 'approval-proposal-001'
  `).run(timestamp());

  console.log('PASS: approved decision consumed exactly once');

  blocked('approval reuse', () =>
    db.prepare(`
      UPDATE remediation_approvals
      SET status = 'available', consumed_at = NULL
      WHERE approval_id = 'approval-proposal-001'
    `).run(),
  );

  db.prepare(`
    UPDATE remediation_proposals SET status = 'executing'
    WHERE proposal_id = 'proposal-001'
  `).run();

  db.prepare(`
    UPDATE remediation_proposals SET status = 'execution_succeeded'
    WHERE proposal_id = 'proposal-001'
  `).run();

  db.prepare(`
    UPDATE remediation_proposals SET status = 'verification_succeeded'
    WHERE proposal_id = 'proposal-001'
  `).run();

  console.log('PASS: execution and verification lifecycle');

  blocked('backwards lifecycle transition', () =>
    db.prepare(`
      UPDATE remediation_proposals SET status = 'approved'
      WHERE proposal_id = 'proposal-001'
    `).run(),
  );

  // A rejection must have a corresponding human decision.
  createProposal('proposal-003', 'c'.repeat(64));
  acceptPolicy('proposal-003');

  db.prepare(`
    INSERT INTO remediation_approvals (
      approval_id, proposal_id, proposal_hash, approver_id,
      decision, decided_at, expires_at, status
    ) VALUES (
      'approval-003', 'proposal-003', ?, 'human-tester',
      'reject', ?, NULL, 'rejected'
    )
  `).run('c'.repeat(64), timestamp());

  db.prepare(`
    UPDATE remediation_proposals SET status = 'approval_rejected'
    WHERE proposal_id = 'proposal-003'
  `).run();

  console.log('PASS: human rejection recorded and enforced');

  // Audit events are append-only.
  blocked('audit event update', () =>
    db.prepare(`
      UPDATE remediation_audit_events
      SET details_json = '{"modified": true}'
      WHERE event_id = 'event-001'
    `).run(),
  );

  blocked('audit event replacement', () =>
    db.prepare(`
      INSERT OR REPLACE INTO remediation_audit_events (
        event_id, proposal_id, approval_id, proposal_hash,
        event_type, occurred_at, thread_id, actor_type,
        actor_id, outcome, details_json
      ) VALUES (
        'event-001', 'proposal-001', NULL, ?,
        'proposal_created', ?, 'test-thread',
        'system', 'aip-agent', 'success', '{"replaced": true}'
      )
    `).run('a'.repeat(64), timestamp()),
  );

  blocked('audit event deletion', () =>
    db.prepare(`
      DELETE FROM remediation_audit_events
      WHERE event_id = 'event-001'
    `).run(),
  );

  assert.deepEqual(db.pragma('foreign_key_check'), []);

  const finalStates = db.prepare(`
    SELECT proposal_id, status
    FROM remediation_proposals
    ORDER BY proposal_id
  `).all();

  assert.deepEqual(finalStates, [
    { proposal_id: 'proposal-001', status: 'verification_succeeded' },
    { proposal_id: 'proposal-002', status: 'pending_approval' },
    { proposal_id: 'proposal-003', status: 'approval_rejected' },
  ]);

  console.log('PASS: foreign-key integrity');
  console.log('PASS: expected final proposal states');
  console.log('\nAll remediation lifecycle tests passed.');
} finally {
  database.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
