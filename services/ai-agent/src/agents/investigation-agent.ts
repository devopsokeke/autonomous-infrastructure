import 'dotenv/config';

import { ChatOpenAI } from '@langchain/openai';

import { AIPLangChainMCP } from '../integrations/langchain-mcp.js';
import { createInvestigationGraph } from '../graphs/investigation-graph.js';

export class AIPInvestigationAgent {
  private mcp: AIPLangChainMCP;
  private graph?: ReturnType<typeof createInvestigationGraph>;

  constructor() {
    this.mcp = new AIPLangChainMCP();
  }

  async connect(): Promise<void> {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is missing from .env');
    }

    const modelName = process.env.OPENAI_MODEL ?? 'gpt-6.2-sol';

    // Connect to the existing AIP MCP server.
    const tools = await this.mcp.connect();

    // Initialize the OpenAI model.
    const model = new ChatOpenAI({
      model: modelName,
      apiKey,
      useResponsesApi: true,
      maxTokens: 1500,
    });

    // Build and compile the LangGraph workflow.
    this.graph = createInvestigationGraph(tools, model);

    console.log(`Investigation graph initialized with model: ${modelName}`);
    console.log(`Available read-only tools: ${tools.length}`);
  }

  async investigate(question: string): Promise<string> {
    if (!this.graph) {
      throw new Error(
        'Investigation graph is not initialized. Call connect() first.',
      );
    }

    if (!question.trim()) {
      throw new Error('Investigation question cannot be empty.');
    }

    // Execute the LangGraph workflow.
    const result = await this.graph.invoke({
      question,
    });

    if (!result.report) {
      throw new Error('Investigation graph returned an empty report.');
    }

    return result.report;
  }

  async close(): Promise<void> {
    await this.mcp.close();
  }
}
