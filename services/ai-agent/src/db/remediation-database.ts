import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';

const CURRENT_SCHEMA_VERSION = 1;

const DEFAULT_DATABASE_PATH = './data/remediation-audit.sqlite';
const DEFAULT_CHECKPOINT_PATH = './data/checkpoints.sqlite';
const DEFAULT_MIGRATION_PATH =
  './src/db/migrations/001-remediation-schema.sql';

export interface RemediationDatabaseOptions {
  databasePath?: string;
  migrationPath?: string;
}

export class RemediationDatabase {
  readonly db: Database.Database;
  readonly databasePath: string;

  constructor(options: RemediationDatabaseOptions = {}) {
    const configuredDatabasePath =
      options.databasePath ??
      process.env.AIP_REMEDIATION_DB ??
      DEFAULT_DATABASE_PATH;

    if (!configuredDatabasePath.trim()) {
      throw new Error('Remediation database path cannot be empty.');
    }

    this.databasePath = path.resolve(configuredDatabasePath);

    const checkpointPath = path.resolve(
      process.env.AIP_CHECKPOINT_DB ?? DEFAULT_CHECKPOINT_PATH,
    );

    if (this.databasePath === checkpointPath) {
      throw new Error(
        'Remediation audit database must be separate from the checkpoint database.',
      );
    }

    const migrationPath = path.resolve(
      options.migrationPath ?? DEFAULT_MIGRATION_PATH,
    );

    fs.mkdirSync(path.dirname(this.databasePath), {
      recursive: true,
    });

    this.db = new Database(this.databasePath);

    try {
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('recursive_triggers = ON');
      this.db.pragma('busy_timeout = 5000');
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = FULL');

      this.applyMigrations(migrationPath);
    } catch (error) {
      this.db.close();

      throw new Error(
        `Failed to initialize remediation database: ${this.databasePath}`,
        { cause: error },
      );
    }
  }

  private applyMigrations(migrationPath: string): void {
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');

    const migrate = this.db.transaction(() => {
      // Acquire the write lock before reading the schema version.
      const currentVersion = this.db.pragma('user_version', {
        simple: true,
      }) as number;

      if (currentVersion > CURRENT_SCHEMA_VERSION) {
        throw new Error(
          `Database schema version ${currentVersion} is newer than the supported version ${CURRENT_SCHEMA_VERSION}.`,
        );
      }

      if (currentVersion === CURRENT_SCHEMA_VERSION) {
        return;
      }

      if (currentVersion !== 0) {
        throw new Error(
          `Unsupported remediation database schema version: ${currentVersion}.`,
        );
      }

      this.db.exec(migrationSql);

      const migratedVersion = this.db.pragma('user_version', {
        simple: true,
      }) as number;

      if (migratedVersion !== CURRENT_SCHEMA_VERSION) {
        throw new Error(
          `Migration did not set the expected schema version ${CURRENT_SCHEMA_VERSION}.`,
        );
      }
    });

    // BEGIN IMMEDIATE serializes concurrent migration attempts.
    // The transaction wrapper automatically rolls back on failure.
    migrate.immediate();
  }

  close(): void {
    if (this.db.open) {
      this.db.close();
    }
  }
}
