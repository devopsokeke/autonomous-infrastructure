import { register } from '../src/monitoring/metrics.js';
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

it('should reject a missing input field', async () => {
  const response = await request(app)
    .post('/predict')
    .send({});

  expect(response.status).toBe(400);
  expect(response.body).toEqual({
    error: 'A non-empty input string is required',
  });
});

it('should reject a non-string input', async () => {
  const response = await request(app)
    .post('/predict')
    .send({ input: 12345 });

  expect(response.status).toBe(400);
  expect(response.body).toEqual({
    error: 'A non-empty input string is required',
  });
});

it('should reject whitespace-only input', async () => {
  const response = await request(app)
    .post('/predict')
    .send({ input: '   ' });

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
it('should increment the inference request counter', async () => {
  const before = await register.getSingleMetricAsString(
    'inference_requests_total'
  );

  const previousValue = Number(before.match(/inference_requests_total\s+([\d.]+)/)?.[1]);

  const response = await request(app)
    .post('/predict')
    .send({ input: 'Test metrics counter' });

  const after = await register.getSingleMetricAsString(
    'inference_requests_total'
  );

  const currentValue = Number(after.match(/inference_requests_total\s+([\d.]+)/)?.[1]);

  expect(response.status).toBe(200);
  expect(currentValue).toBe(previousValue + 1);
});

it('should increment the failed inference counter', async () => {
  const before = await register.getSingleMetricAsString(
    'inference_requests_failed_total'
  );

  const previousValue = Number(before.match(/inference_requests_failed_total\s+([\d.]+)/)?.[1]);

  const response = await request(app)
    .post('/predict')
    .send({ input: '__simulate_failure__' });

  const after = await register.getSingleMetricAsString(
    'inference_requests_failed_total'
  );

  const currentValue = Number(after.match(/inference_requests_failed_total\s+([\d.]+)/)?.[1]);

  expect(response.status).toBe(500);
  expect(currentValue).toBe(previousValue + 1);
});

it('should expose Prometheus metrics', async () => {
  const response = await request(app).get('/metrics');

  expect(response.status).toBe(200);
  expect(response.headers['content-type']).toContain('text/plain');
  expect(response.text).toContain('inference_requests_total');
  expect(response.text).toContain('inference_duration_seconds');
  expect(response.text).toContain('inference_requests_failed_total');
});
it('should record inference processing duration', async () => {
  const before = await register.getSingleMetricAsString(
    'inference_duration_seconds'
  );

  const previousCount = Number(
    before.match(/inference_duration_seconds_count\s+([\d.]+)/)?.[1]
  );

  const response = await request(app)
    .post('/predict')
    .send({ input: 'Test inference duration' });

  const after = await register.getSingleMetricAsString(
    'inference_duration_seconds'
  );

  const currentCount = Number(
    after.match(/inference_duration_seconds_count\s+([\d.]+)/)?.[1]
  );

  expect(response.status).toBe(200);
  expect(currentCount).toBe(previousCount + 1);
});
});
