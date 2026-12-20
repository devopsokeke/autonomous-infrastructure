CREATE TABLE remediation_proposals (
    proposal_id TEXT PRIMARY KEY
        CHECK (length(trim(proposal_id)) > 0),

    schema_version TEXT NOT NULL
        CHECK (schema_version = '1.0'),

    action TEXT NOT NULL
        CHECK (action = 'kubernetes.deployment.scale_up'),

    cluster TEXT NOT NULL
        CHECK (length(trim(cluster)) > 0),

    namespace TEXT NOT NULL
        CHECK (namespace = 'aip-remediation-lab'),

    deployment TEXT NOT NULL
        CHECK (length(trim(deployment)) > 0),

    current_replicas INTEGER NOT NULL
        CHECK (current_replicas BETWEEN 0 AND 3),

    desired_replicas INTEGER NOT NULL
        CHECK (
            desired_replicas BETWEEN 1 AND 4
            AND desired_replicas = current_replicas + 1
        ),

    reason TEXT NOT NULL
        CHECK (length(trim(reason)) > 0),

    evidence_json TEXT NOT NULL
        CHECK (
            json_valid(evidence_json)
            AND json_type(evidence_json) = 'array'
            AND json_array_length(evidence_json) > 0
        ),

    proposed_risk TEXT NOT NULL
        CHECK (proposed_risk IN ('low', 'medium', 'high', 'critical')),

    policy_risk TEXT
        CHECK (
            policy_risk IS NULL
            OR policy_risk IN ('low', 'medium', 'high', 'critical')
        ),

    policy_version TEXT,

    proposal_hash TEXT NOT NULL UNIQUE
        CHECK (
            length(proposal_hash) = 64
            AND proposal_hash NOT GLOB '*[^0-9a-f]*'
        ),

    status TEXT NOT NULL DEFAULT 'proposed'
        CHECK (
            status IN (
                'proposed',
                'pending_approval',
                'policy_rejected',
                'approval_rejected',
                'approval_expired',
                'approved',
                'pre_execution_rejected',
                'executing',
                'execution_succeeded',
                'execution_failed',
                'verification_succeeded',
                'verification_failed'
            )
        ),

    created_at TEXT NOT NULL
        CHECK (
            substr(created_at, -1) = 'Z'
            AND julianday(created_at) IS NOT NULL
        ),

    expires_at TEXT NOT NULL
        CHECK (
            substr(expires_at, -1) = 'Z'
            AND julianday(expires_at) IS NOT NULL
        ),

    CHECK (julianday(expires_at) > julianday(created_at)),

    CHECK (
        (policy_version IS NULL AND policy_risk IS NULL)
        OR
        (
            policy_version IS NOT NULL
            AND length(trim(policy_version)) > 0
            AND policy_risk IS NOT NULL
        )
    ),

    CHECK (
        status = 'proposed'
        OR policy_version IS NOT NULL
    ),

    UNIQUE (proposal_id, proposal_hash)
);

CREATE TABLE remediation_approvals (
    approval_id TEXT PRIMARY KEY
        CHECK (length(trim(approval_id)) > 0),

    proposal_id TEXT NOT NULL UNIQUE,

    proposal_hash TEXT NOT NULL,

    approver_id TEXT NOT NULL
        CHECK (length(trim(approver_id)) > 0),

    decision TEXT NOT NULL
        CHECK (decision IN ('approve', 'reject')),

    decided_at TEXT NOT NULL
        CHECK (
            substr(decided_at, -1) = 'Z'
            AND julianday(decided_at) IS NOT NULL
        ),

    expires_at TEXT
        CHECK (
            expires_at IS NULL
            OR (
                substr(expires_at, -1) = 'Z'
                AND julianday(expires_at) IS NOT NULL
            )
        ),

    consumed_at TEXT
        CHECK (
            consumed_at IS NULL
            OR (
                substr(consumed_at, -1) = 'Z'
                AND julianday(consumed_at) IS NOT NULL
            )
        ),

    status TEXT NOT NULL
        CHECK (
            status IN ('available', 'consumed', 'expired', 'revoked', 'rejected')
        ),

    FOREIGN KEY (proposal_id, proposal_hash)
        REFERENCES remediation_proposals (proposal_id, proposal_hash),

    CHECK (
        (
            decision = 'approve'
            AND expires_at IS NOT NULL
            AND julianday(expires_at) > julianday(decided_at)
            AND status IN ('available', 'consumed', 'expired', 'revoked')
        )
        OR
        (
            decision = 'reject'
            AND expires_at IS NULL
            AND consumed_at IS NULL
            AND status = 'rejected'
        )
    ),

    CHECK (
        (status = 'consumed' AND consumed_at IS NOT NULL)
        OR
        (status <> 'consumed' AND consumed_at IS NULL)
    ),

    UNIQUE (approval_id, proposal_id, proposal_hash)
);

CREATE TABLE remediation_audit_events (
    event_id TEXT PRIMARY KEY
        CHECK (length(trim(event_id)) > 0),

    proposal_id TEXT NOT NULL,

    approval_id TEXT,

    proposal_hash TEXT NOT NULL,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'proposal_created',
                'policy_approved',
                'policy_rejected',
                'approval_requested',
                'approval_granted',
                'approval_rejected',
                'approval_expired',
                'pre_execution_validation_passed',
                'pre_execution_validation_failed',
                'execution_started',
                'execution_succeeded',
                'execution_failed',
                'verification_succeeded',
                'verification_failed'
            )
        ),

    occurred_at TEXT NOT NULL
        CHECK (
            substr(occurred_at, -1) = 'Z'
            AND julianday(occurred_at) IS NOT NULL
        ),

    thread_id TEXT NOT NULL
        CHECK (length(trim(thread_id)) > 0),

    actor_type TEXT NOT NULL
        CHECK (actor_type IN ('system', 'human', 'agent')),

    actor_id TEXT NOT NULL
        CHECK (length(trim(actor_id)) > 0),

    outcome TEXT NOT NULL
        CHECK (outcome IN ('success', 'rejected', 'failed')),

    details_json TEXT NOT NULL
        CHECK (
            json_valid(details_json)
            AND json_type(details_json) = 'object'
        ),

    FOREIGN KEY (proposal_id, proposal_hash)
        REFERENCES remediation_proposals (proposal_id, proposal_hash),

    FOREIGN KEY (approval_id, proposal_id, proposal_hash)
        REFERENCES remediation_approvals (
            approval_id,
            proposal_id,
            proposal_hash
        )
);

CREATE INDEX idx_remediation_proposals_status
    ON remediation_proposals (status);

CREATE INDEX idx_remediation_approvals_status_expiry
    ON remediation_approvals (status, expires_at);

CREATE INDEX idx_remediation_audit_proposal_time
    ON remediation_audit_events (proposal_id, occurred_at);

CREATE TRIGGER remediation_proposals_snapshot_immutable
BEFORE UPDATE OF
    proposal_id,
    schema_version,
    action,
    cluster,
    namespace,
    deployment,
    current_replicas,
    desired_replicas,
    reason,
    evidence_json,
    proposed_risk,
    proposal_hash,
    created_at,
    expires_at
ON remediation_proposals
BEGIN
    SELECT RAISE(ABORT, 'Remediation proposal snapshot is immutable');
END;

CREATE TRIGGER remediation_proposals_no_delete
BEFORE DELETE ON remediation_proposals
BEGIN
    SELECT RAISE(ABORT, 'Remediation proposals cannot be deleted');
END;

CREATE TRIGGER remediation_approvals_decision_immutable
BEFORE UPDATE OF
    approval_id,
    proposal_id,
    proposal_hash,
    approver_id,
    decision,
    decided_at,
    expires_at
ON remediation_approvals
BEGIN
    SELECT RAISE(ABORT, 'Remediation approval decision is immutable');
END;

CREATE TRIGGER remediation_approvals_no_delete
BEFORE DELETE ON remediation_approvals
BEGIN
    SELECT RAISE(ABORT, 'Remediation approvals cannot be deleted');
END;

CREATE TRIGGER remediation_audit_events_no_update
BEFORE UPDATE ON remediation_audit_events
BEGIN
    SELECT RAISE(ABORT, 'Remediation audit events are append-only');
END;

CREATE TRIGGER remediation_audit_events_no_delete
BEFORE DELETE ON remediation_audit_events
BEGIN
    SELECT RAISE(ABORT, 'Remediation audit events are append-only');
END;

CREATE TRIGGER remediation_proposals_initial_state
BEFORE INSERT ON remediation_proposals
WHEN NEW.status <> 'proposed'
    OR NEW.policy_version IS NOT NULL
    OR NEW.policy_risk IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'New proposals must start in proposed state');
END;

CREATE TRIGGER remediation_proposals_valid_transitions
BEFORE UPDATE OF status ON remediation_proposals
WHEN NEW.status <> OLD.status
AND NOT (
    (OLD.status = 'proposed'
        AND NEW.status IN ('pending_approval', 'policy_rejected'))
    OR
    (OLD.status = 'pending_approval'
        AND NEW.status IN ('approval_rejected', 'approval_expired', 'approved'))
    OR
    (OLD.status = 'approved'
        AND NEW.status IN (
            'pre_execution_rejected',
            'approval_expired',
            'executing'
        ))
    OR
    (OLD.status = 'executing'
        AND NEW.status IN ('execution_succeeded', 'execution_failed'))
    OR
    (OLD.status = 'execution_succeeded'
        AND NEW.status IN ('verification_succeeded', 'verification_failed'))
)
BEGIN
    SELECT RAISE(ABORT, 'Invalid remediation proposal state transition');
END;

CREATE TRIGGER remediation_proposals_policy_decision_immutable
BEFORE UPDATE OF policy_version, policy_risk ON remediation_proposals
WHEN OLD.policy_version IS NOT NULL
AND (
    NEW.policy_version IS NOT OLD.policy_version
    OR NEW.policy_risk IS NOT OLD.policy_risk
)
BEGIN
    SELECT RAISE(ABORT, 'Policy decision is immutable once recorded');
END;


CREATE TRIGGER remediation_approvals_valid_insert
BEFORE INSERT ON remediation_approvals
WHEN NOT EXISTS (
    SELECT 1
    FROM remediation_proposals AS p
    WHERE p.proposal_id = NEW.proposal_id
      AND p.proposal_hash = NEW.proposal_hash
      AND p.status = 'pending_approval'
      AND julianday(p.expires_at) > julianday('now')
      AND (
          NEW.decision = 'reject'
          OR (
              NEW.decision = 'approve'
              AND NEW.expires_at IS NOT NULL
              AND julianday(NEW.expires_at) <= julianday(p.expires_at)
          )
      )
)
OR NOT (
    (
        NEW.decision = 'approve'
        AND NEW.status = 'available'
        AND julianday(NEW.decided_at) <= julianday('now')
        AND julianday(NEW.expires_at) > julianday('now')
        AND julianday(NEW.expires_at)
            <= julianday(NEW.decided_at, '+10 minutes')
    )
    OR
    (
        NEW.decision = 'reject'
        AND NEW.status = 'rejected'
        AND julianday(NEW.decided_at) <= julianday('now')
    )
)
BEGIN
    SELECT RAISE(ABORT, 'Invalid approval insertion or expired proposal');
END;

CREATE TRIGGER remediation_approvals_single_use
BEFORE UPDATE OF status, consumed_at ON remediation_approvals
WHEN (
    NEW.status <> OLD.status
    OR NEW.consumed_at IS NOT OLD.consumed_at
)
AND NOT (
    OLD.status = 'available'
    AND OLD.consumed_at IS NULL
    AND (
        (
            NEW.status = 'consumed'
            AND EXISTS (
                SELECT 1
                FROM remediation_proposals
                WHERE proposal_id = OLD.proposal_id
                  AND proposal_hash = OLD.proposal_hash
                  AND status = 'approved'
            )
            AND NEW.consumed_at IS NOT NULL
            AND julianday(NEW.consumed_at) >= julianday(OLD.decided_at)
            AND julianday(NEW.consumed_at) < julianday(OLD.expires_at)
            AND julianday(NEW.consumed_at) <= julianday('now')
        )
        OR
        (
            NEW.status = 'expired'
            AND NEW.consumed_at IS NULL
            AND julianday('now') >= julianday(OLD.expires_at)
        )
        OR
        (
            NEW.status = 'revoked'
            AND NEW.consumed_at IS NULL
        )
    )
)
BEGIN
    SELECT RAISE(ABORT, 'Approval cannot be reused or have its state reversed');
END;

CREATE TRIGGER remediation_proposals_approval_outcome_required
BEFORE UPDATE OF status ON remediation_proposals
WHEN
    (
        NEW.status = 'approval_rejected'
        AND NOT EXISTS (
            SELECT 1
            FROM remediation_approvals
            WHERE proposal_id = NEW.proposal_id
              AND proposal_hash = NEW.proposal_hash
              AND decision = 'reject'
              AND status = 'rejected'
        )
    )
    OR
    (
        NEW.status = 'approval_expired'
        AND NOT (
            EXISTS (
                SELECT 1
                FROM remediation_approvals
                WHERE proposal_id = NEW.proposal_id
                  AND proposal_hash = NEW.proposal_hash
                  AND decision = 'approve'
                  AND status = 'expired'
            )
            OR
            (
                julianday(NEW.expires_at) <= julianday('now')
                AND (
                    NOT EXISTS (
                        SELECT 1
                        FROM remediation_approvals
                        WHERE proposal_id = NEW.proposal_id
                    )
                    OR EXISTS (
                        SELECT 1
                        FROM remediation_approvals
                        WHERE proposal_id = NEW.proposal_id
                          AND decision = 'approve'
                          AND status = 'revoked'
                    )
                )
            )
        )
    )
BEGIN
    SELECT RAISE(ABORT, 'Approval outcome does not match its recorded decision or expiry');
END;


CREATE TRIGGER remediation_proposals_approval_required
BEFORE UPDATE OF status ON remediation_proposals
WHEN NEW.status = 'approved'
AND NOT EXISTS (
    SELECT 1
    FROM remediation_approvals
    WHERE proposal_id = NEW.proposal_id
      AND proposal_hash = NEW.proposal_hash
      AND decision = 'approve'
      AND status = 'available'
      AND julianday(expires_at) > julianday('now')
)
BEGIN
    SELECT RAISE(ABORT, 'Proposal cannot be approved without a valid approval record');
END;


CREATE TRIGGER remediation_proposals_execution_requires_consumed_approval
BEFORE UPDATE OF status ON remediation_proposals
WHEN NEW.status = 'executing'
AND NOT EXISTS (
    SELECT 1
    FROM remediation_approvals
    WHERE proposal_id = NEW.proposal_id
      AND proposal_hash = NEW.proposal_hash
      AND decision = 'approve'
      AND status = 'consumed'
      AND julianday(consumed_at) < julianday(expires_at)
      AND julianday(consumed_at) <= julianday('now')
      AND julianday(expires_at) > julianday('now')
)
BEGIN
    SELECT RAISE(ABORT, 'Execution requires a consumed, currently valid approval');
END;

CREATE TRIGGER remediation_proposals_rejection_requires_revoked_approval
BEFORE UPDATE OF status ON remediation_proposals
WHEN NEW.status = 'pre_execution_rejected'
AND NOT EXISTS (
    SELECT 1
    FROM remediation_approvals
    WHERE proposal_id = NEW.proposal_id
      AND proposal_hash = NEW.proposal_hash
      AND decision = 'approve'
      AND status IN ('revoked', 'expired')
)
BEGIN
    SELECT RAISE(ABORT, 'Pre-execution rejection requires approval invalidation');
END;

PRAGMA user_version = 1;
