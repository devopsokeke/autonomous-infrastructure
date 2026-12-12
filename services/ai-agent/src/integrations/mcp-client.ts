
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

export class AIPMCPClient {
  private client: Client;
  private transport: StdioClientTransport;
  private connected = false;

  constructor() {
    this.client = new Client({
      name: 'aip-investigation-agent',
      version: '1.0.0',
    });

    this.transport = new StdioClientTransport({
      command: 'npx',
      args: ['tsx', 'src/server.ts'],
      cwd: '../mcp-server',
      env: {
        ...process.env,
        PROMETHEUS_URL: 'http://127.0.0.1:9090',
      },
    });
  }

  async connect(): Promise<void> {
    await this.client.connect(this.transport);
    this.connected = true;

    console.log('Connected to AIP MCP server.');
  }

  async discoverTools() {
    if (!this.connected) {
      throw new Error('MCP client is not connected.');
    }

    const result = await this.client.listTools();

    console.log(`Discovered ${result.tools.length} MCP tools.`);

    return result.tools;
  }

  async callTool(name: string, args: Record<string, unknown> = {}) {
    if (!this.connected) {
      throw new Error('MCP client is not connected.');
    }

    return await this.client.callTool({
      name,
      arguments: args,
    });
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.client.close();
      this.connected = false;

      console.log('Disconnected from AIP MCP server.');
    }
  }
}
