import {
  Registry,
  Counter,
  Histogram,
} from '@prometheus-io/client';

// Create a dedicated Prometheus registry
export const register = new Registry();

// Count total inference requests
export const inferenceRequestsTotal = new Counter({
  name: 'inference_requests_total',
  help: 'Total number of inference requests',
  registers: [register],
});

// Measure inference processing duration
export const inferenceDurationSeconds = new Histogram({
  name: 'inference_duration_seconds',
  help: 'Inference processing duration in seconds',
  registers: [register],
  buckets: [0.1, 0.25, 0.5, 1, 2, 5],
});
// Count failed inference requests
export const inferenceRequestsFailedTotal = new Counter({
  name: 'inference_requests_failed_total',
  help: 'Total number of failed inference requests',
  registers: [register],
});
