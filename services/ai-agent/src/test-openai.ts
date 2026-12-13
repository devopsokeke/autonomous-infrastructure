import 'dotenv/config';
import OpenAI from 'openai';

async function main(): Promise<void> {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is missing from .env');
  }

  const openai = new OpenAI({ apiKey });

  console.log('Connecting to OpenAI API...');

  const response = await openai.responses.create({
    model: process.env.OPENAI_MODEL ?? 'gpt-6.2-sol',
    instructions:
      'You are an infrastructure engineering assistant. Answer concisely.',
    input: 'Reply with: AIP OpenAI connection successful.',
    max_output_tokens: 100,
  });

  console.log('\nModel response:');
  console.log(response.output_text);

  console.log('\nRequest ID:', response._request_id);
  console.log('Model:', response.model);
  console.log('Input tokens:', response.usage?.input_tokens);
  console.log('Output tokens:', response.usage?.output_tokens);
}

main().catch((error: unknown) => {
  if (error instanceof OpenAI.APIError) {
    console.error('OpenAI API error:', error.status, error.code);
    console.error('Request ID:', error.requestID);
  } else {
    console.error(
      'Connection test failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
  }

  process.exitCode = 1;
});
