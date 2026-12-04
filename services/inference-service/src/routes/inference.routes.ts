import { Router, Request, Response } from 'express';
import { runInference } from '../services/inference.service.js';
import {
  register,
  inferenceRequestsTotal,
  inferenceDurationSeconds,
  inferenceRequestsFailedTotal,
} from '../monitoring/metrics.js';

const router = Router();

// Health check
router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'healthy',
  });
});

// Readiness check
router.get('/ready', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ready',
  });
});

// Simulated AI inference
router.post('/predict', async (req: Request, res: Response) => {
  const { input } = req.body ?? {};

  if (typeof input !== 'string' || input.trim().length === 0) {
    res.status(400).json({
      error: 'A non-empty input string is required',
    });
    return;
  }

  inferenceRequestsTotal.inc();

  const endTimer = inferenceDurationSeconds.startTimer();

  try {
    const result = await runInference({ input });

    res.status(200).json(result);
  } catch (error) {
    inferenceRequestsFailedTotal.inc();

    console.error('Inference request failed:', error);

    res.status(500).json({
      error: 'Inference processing failed',
    });
  } finally {
    endTimer();
  }
});

// Prometheus metrics
router.get('/metrics', async (_req: Request, res: Response) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

export default router;
