import express from 'express';
import inferenceRoutes from './routes/inference.routes.js';

const app = express();

// Parse incoming JSON requests
app.use(express.json());

// Register inference API routes
app.use(inferenceRoutes);

export default app;
