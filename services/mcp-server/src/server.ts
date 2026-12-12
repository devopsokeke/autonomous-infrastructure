import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as k8s from '@kubernetes/client-node';
import { registerKubernetesTools } from './integrations/kubernetes/tools.js';
import { registerPrometheusTools } from './integrations/prometheus/tools.js';

const kubeConfig = new k8s.KubeConfig();
kubeConfig.loadFromDefault();

const coreApi = kubeConfig.makeApiClient(k8s.CoreV1Api);

const PROMETHEUS_URL =
  process.env.PROMETHEUS_URL ?? 'http://127.0.0.1:9090';

const server = new McpServer({
  name: 'aip-infrastructure-mcp',
  version: '1.0.0',
});

registerKubernetesTools(server, coreApi, kubeConfig);
registerPrometheusTools(server, PROMETHEUS_URL);

void serveStdio(() => server);

console.error('AIP Infrastructure MCP server started.');
