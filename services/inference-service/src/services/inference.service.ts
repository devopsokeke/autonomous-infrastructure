export interface InferenceRequest {
  input: string;
}

export interface InferenceResponse {
  prediction: string;
  confidence: number;
  processingTimeMs: number;
}

export async function runInference(
  request: InferenceRequest
): Promise<InferenceResponse> {
  const startTime = Date.now();

  // Simulate AI model processing time
  await new Promise((resolve) => setTimeout(resolve, 500));

  // Controlled failure for testing monitoring and recovery
  if (request.input === '__simulate_failure__') {
    throw new Error('Simulated inference failure');
  }

  const prediction = `Processed: ${request.input}`;

  const confidence = 0.95;

  const processingTimeMs = Date.now() - startTime;

  return {
    prediction,
    confidence,
    processingTimeMs,
  };
}
