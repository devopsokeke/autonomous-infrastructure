import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

export function registerPrometheusTools(
  server: McpServer,
  prometheusUrl: string,
): void {
  server.registerTool(
    'prometheus_query',
    {
      description:
        'Execute a read-only instant PromQL query against Prometheus and return the resulting metrics.',
      inputSchema: z.object({
        query: z.string().min(1).max(2000)
          .describe('A valid PromQL instant query, for example: up or sum(rate(container_cpu_usage_seconds_total[5m]))'),
      }),
    },
    async ({ query }) => {
      try {
        const url = new URL('/api/v1/query', prometheusUrl);
        url.searchParams.set('query', query);

        const response = await fetch(url, {
          method: 'GET',
          signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) {
          throw new Error(
            `Prometheus returned HTTP ${response.status}: ${response.statusText}`,
          );
        }

        const result = await response.json();

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);

        console.error('prometheus_query failed:', message);

        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Unable to execute Prometheus query: ${message}`,
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'prometheus_alerts',
    {
      description:
        'Retrieve Prometheus alerts, optionally filtered by state and severity. Read-only.',
      inputSchema: z.object({
        state: z.enum(['firing', 'pending']).optional()
          .describe('Filter alerts by state.'),
        severity: z.enum(['critical', 'warning', 'info', 'none']).optional()
          .describe('Filter alerts by severity.'),
      }),
    },
    async ({ state, severity }) => {
      try {
        const url = new URL('/api/v1/alerts', prometheusUrl);

        const response = await fetch(url, {
          method: 'GET',
          signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) {
          throw new Error(
            `Prometheus API returned HTTP ${response.status}: ${response.statusText}`,
          );
        }

        const payload = await response.json() as {
          status: string;
          data?: {
            alerts?: Array<{
              state?: string;
              labels?: Record<string, string>;
              [key: string]: unknown;
            }>;
          };
        };

        if (payload.status !== 'success') {
          throw new Error('Prometheus returned an unsuccessful response.');
        }

        let alerts = payload.data?.alerts ?? [];

        if (state) {
          alerts = alerts.filter(alert => alert.state === state);
        }

        if (severity) {
          alerts = alerts.filter(
            alert => alert.labels?.severity === severity,
          );
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                count: alerts.length,
                filters: {
                  state: state ?? 'all',
                  severity: severity ?? 'all',
                },
                alerts,
              }, null, 2),
            },
          ],
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);

        console.error('prometheus_alerts failed:', message);

        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Unable to retrieve Prometheus alerts: ${message}`,
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'prometheus_targets',
    {
      description:
        'List Prometheus scrape targets and their health, including scrape errors.',
      inputSchema: {
        health: z.enum(['up', 'down', 'unknown']).optional(),
      },
    },
    async ({ health }) => {
      try {
        const response = await fetch(
          `${prometheusUrl}/api/v1/targets`,
          { signal: AbortSignal.timeout(10000) },
        );

        if (!response.ok) {
          throw new Error(
            `Prometheus returned HTTP ${response.status}`,
          );
        }

        const payload = await response.json();

        if (payload.status !== 'success') {
          throw new Error('Prometheus target query was unsuccessful');
        }

        const activeTargets = payload.data?.activeTargets ?? [];

        const targets = activeTargets
          .filter((target: any) => {
            return !health || target.health === health;
          })
          .map((target: any) => ({
            job: target.labels?.job ?? 'unknown',
            instance: target.labels?.instance ?? 'unknown',
            health: target.health,
            scrapeUrl: target.scrapeUrl,
            lastError: target.lastError || null,
            lastScrape: target.lastScrape,
            lastScrapeDuration: target.lastScrapeDuration,
          }));

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  totalActiveTargets: activeTargets.length,
                  returnedTargets: targets.length,
                  healthFilter: health ?? 'all',
                  targets,
                },
                null,
                2,
              ),
            },
          ],
        };
      } catch (error) {
        console.error('prometheus_targets failed:', error);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error:
                  error instanceof Error
                    ? error.message
                    : String(error),
              }),
            },
          ],
          isError: true,
        };
      }
    },
  );
}
