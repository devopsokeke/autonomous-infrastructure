
import { AIPLangChainMCP } from './integrations/langchain-mcp.js';

async function main(): Promise<void> {
  const mcp = new AIPLangChainMCP();

  try {
    console.log('\n===== LANGCHAIN MCP INTEGRATION TEST =====');

    const tools = await mcp.connect();

    console.log('\n===== DISCOVERED LANGCHAIN TOOLS =====');

    for (const tool of tools) {
      console.log(`Name: ${tool.name}`);
      console.log(`Description: ${tool.description}`);
      console.log('---');
    }

    console.log('\n===== TESTING LIST_PODS TOOL =====');

    const listPodsTool = tools.find(
      (tool) => tool.name.endsWith('list_pods'),
    );

    if (!listPodsTool) {
      throw new Error('list_pods tool was not discovered.');
    }

    const result = await listPodsTool.invoke({});

    console.log('\n===== KUBERNETES TOOL RESULT =====');
    console.log(JSON.stringify(result, null, 2));

    console.log('\n===== LANGCHAIN MCP TEST COMPLETED =====');
  } catch (error) {
    console.error('\nLangChain MCP test failed:', error);
    process.exitCode = 1;
  } finally {
    await mcp.close();
  }
}

main();
