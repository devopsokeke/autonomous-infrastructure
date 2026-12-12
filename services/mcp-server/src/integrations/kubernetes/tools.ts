import { McpServer } from '@modelcontextprotocol/server';
import * as k8s from '@kubernetes/client-node';
import * as z from 'zod/v4';

export function registerKubernetesTools(
  server: McpServer,
  coreApi: k8s.CoreV1Api,
  kubeConfig: k8s.KubeConfig,
): void {
  server.registerTool(
    'list_pods',
    {
      description:
        'List Kubernetes pods with their namespace, status, readiness, restart count, and node placement. Read-only.',
      inputSchema: z.object({
        namespace: z.string().min(1).optional()
          .describe('Kubernetes namespace. Omit to list pods across all namespaces.'),
      }),
    },
    async ({ namespace }) => {
      try {
        const response = namespace
          ? await coreApi.listNamespacedPod({ namespace })
          : await coreApi.listPodForAllNamespaces({});

        const pods = response.items.map((pod) => {
          const containerStatuses = pod.status?.containerStatuses ?? [];

          const readyContainers = containerStatuses.filter(
            (container) => container.ready,
          ).length;

          const totalRestarts = containerStatuses.reduce(
            (total, container) => total + container.restartCount,
            0,
          );

          return {
            name: pod.metadata?.name ?? 'unknown',
            namespace: pod.metadata?.namespace ?? 'unknown',
            phase: pod.status?.phase ?? 'Unknown',
            ready: `${readyContainers}/${containerStatuses.length}`,
            restarts: totalRestarts,
            node: pod.spec?.nodeName ?? 'unassigned',
            startTime: pod.status?.startTime?.toISOString() ?? null,
          };
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  cluster: kubeConfig.getCurrentContext(),
                  namespace: namespace ?? 'all',
                  count: pods.length,
                  pods,
                },
                null,
                2,
              ),
            },
          ],
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);

        console.error('list_pods failed:', message);

        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Unable to list Kubernetes pods: ${message}`,
            },
          ],
        };
      }
    },
  );
}
