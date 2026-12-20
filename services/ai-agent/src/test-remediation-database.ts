import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';

import { RemediationDatabase } from './db/remediation-database.js';

const tempDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'aip-remediation-db-'),
);

const migrationPath = path.resolve(
  'src/db/migrations/001-remediation-schema.sql',
);

const originalCheckpointPath = process.env.AIP_CHECKPOINT_DB;

try {
  const databasePath = path.join(tempDir, 'remediation-audit.sqlite');

  // Test initial database creation and migration.
  const firstDatabase = new RemediationDatabase({
    databasePath,
    migrationPath,
  });

  try {
    assert.equal(
      firstDatabase.db.pragma('user_version', { simple: true }),
      1,
    );

    assert.equal(
      firstDatabase.db.pragma('foreign_keys', { simple: true }),
      1,
    );

    assert.equal(
      firstDatabase.db.pragma('recursive_triggers', { simple: true }),
      1,
    );

    assert.equal(
      firstDatabase.db.pragma('journal_mode', { simple: true }),
      'wal',
    );

    const tables = firstDatabase.db
      .prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name LIKE 'remediation_%'
        ORDER BY name
      `)
      .all() as { name: string }[];

    assert.deepEqual(
      tables.map((table) => table.name),
      [
        'remediation_approvals',
        'remediation_audit_events',
        'remediation_proposals',
      ],
    );

    const triggerCount = firstDatabase.db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM sqlite_master
        WHERE type = 'trigger'
          AND name LIKE 'remediation_%'
      `)
      .get() as { count: number };

    assert.equal(triggerCount.count, 15);

    assert.deepEqual(
      firstDatabase.db.pragma('foreign_key_check'),
      [],
    );

    console.log('PASS: initial database creation and migration');
    console.log('PASS: all three remediation tables created');
    console.log('PASS: all 15 triggers created');
    console.log('PASS: foreign keys enabled');
    console.log('PASS: WAL journal mode enabled');
    console.log('PASS: schema version 1 recorded');
  } finally {
    firstDatabase.close();
  }

  // Test reopening an existing database.
  const reopenedDatabase = new RemediationDatabase({
    databasePath,
    migrationPath,
  });

  try {
    assert.equal(
      reopenedDatabase.db.pragma('user_version', { simple: true }),
      1,
    );

    const tableCount = reopenedDatabase.db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM sqlite_master
        WHERE type = 'table'
          AND name LIKE 'remediation_%'
      `)
      .get() as { count: number };

    assert.equal(tableCount.count, 3);

    console.log('PASS: database reopens without duplicate migration');
  } finally {
    reopenedDatabase.close();
  }

  // Ensure the audit database cannot share the checkpoint path.
  process.env.AIP_CHECKPOINT_DB = databasePath;

  assert.throws(
    () =>
      new RemediationDatabase({
        databasePath,
        migrationPath,
      }),
    /must be separate from the checkpoint database/,
  );

  console.log('PASS: checkpoint database path separation enforced');

  // Test rejection of a database with a future schema version.
  const futureDatabasePath = path.join(tempDir, 'future-schema.sqlite');
  const futureDatabase = new Database(futureDatabasePath);

  try {
    futureDatabase.pragma('user_version = 99');
  } finally {
    futureDatabase.close();
  }

  assert.throws(
    () =>
      new RemediationDatabase({
        databasePath: futureDatabasePath,
        migrationPath,
      }),
    (error: unknown) =>
      error instanceof Error &&
      error.cause instanceof Error &&
      /newer than the supported version/.test(error.cause.message),
  );

  console.log('PASS: unsupported future schema version rejected');

  console.log('\nAll remediation database initialization tests passed.');
} finally {
  if (originalCheckpointPath === undefined) {
    delete process.env.AIP_CHECKPOINT_DB;
  } else {
    process.env.AIP_CHECKPOINT_DB = originalCheckpointPath;
  }

  fs.rmSync(tempDir, { recursive: true, force: true });
}
