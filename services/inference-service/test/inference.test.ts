import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('Inference Service API', () => {
  it('should return healthy status', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'healthy',
    });
  });

  it('should return ready status', async () => {
    const response = await request(app).get('/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ready',
    });
  });

  it('should process a valid inference request', async () => {
    const response = await request(app)
      .post('/predict')
      .send({ input: 'Explain Kubernetes' });

    expect(response.status).toBe(200);
    expect(response.body.prediction).toBe(
      'Processed: Explain Kubernetes'
    );
    expect(response.body.confidence).toBe(0.95);
    expect(response.body.processingTimeMs).toBeGreaterThan(0);
  });

  it('should reject an empty input', async () => {
    const response = await request(app)
      .post('/predict')
      .send({ input: '' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'A non-empty input string is required',
    });
  });

  it('should handle simulated inference failure', async () => {
    const response = await request(app)
      .post('/predict')
      .send({ input: '__simulate_failure__' });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: 'Inference processing failed',
    });
  });
});
