
import { MCPAdapter } from '@langchain/mcp-adapters';
import type { DynamicStructuredTool } from '@langchain/core/tools';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

export class AIPLangChainMCP {
  private adapter: MCPAdapter;
  private tools: DynamicStructuredTool[] = [];

  constructor() {
    const mcpServerDirectory = resolve(
      currentDirectory,
      '../../../mcp-server',
    );

    this.adapter = new MCPAdapter({
      servers: {
        aipInfrastructure: {
          transport: 'stdio',
          command: 'npx',
          args: ['tsx', 'src/server.ts'],
          cwd: mcpServerDirectory,
          env: {
            PATH: process.env.PATH ?? '',
            HOME: process.env.HOME ?? '',
            PROMETHEUS_URL:
              process.env.PROMETHEUS_URL ?? 'http://127.0.0.1:9090',
          },
        },
      },
    });
  }

  async connect(): Promise<DynamicStructuredTool[]> {
    this.tools = await this.adapter.listTools();

    console.log(
      `Connected to AIP MCP through LangChain. Discovered ${this.tools.length} tools.`,
    );

    return this.tools;
  }

  getTools(): DynamicStructuredTool[] {
    if (this.tools.length === 0) {
      throw new Error('No MCP tools loaded. Call connect() first.');
    }

    return this.tools;
  }

  async close(): Promise<void> {
    await this.adapter.close();
    this.tools = [];

    console.log('LangChain MCP connections closed.');
  }
}
