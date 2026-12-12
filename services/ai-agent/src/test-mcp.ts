
import { AIPMCPClient } from './integrations/mcp-client.js';

async function main(): Promise<void> {
  const mcp = new AIPMCPClient();

  try {
    console.log('\n===== AIP MCP CONNECTION TEST =====');

    await mcp.connect();

    const tools = await mcp.discoverTools();

    console.log('\n===== DISCOVERED TOOLS =====');

    for (const tool of tools) {
      console.log(`\nName: ${tool.name}`);
      console.log(`Description: ${tool.description ?? 'No description'}`);
      console.log(
        'Input schema:',
        JSON.stringify(tool.inputSchema, null, 2),
      );
    }

    console.log('\n===== MCP DISCOVERY COMPLETED =====');
  } catch (error) {
    console.error('\nMCP test failed:', error);
    process.exitCode = 1;
  } finally {
    await mcp.disconnect();
  }
}

main();
