import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getShipmentTracking, validateTrackingId } from './src/server/trackingService.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  app.use(express.json());

  // API Health Check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'Flipkart Order Tracking API',
      timestamp: new Date().toISOString()
    });
  });

  // Tracking ID validation endpoint
  app.get('/api/validate/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const result = validateTrackingId(id);
    res.json(result);
  });

  // Primary Shipment Tracking Endpoint (GET)
  app.get('/api/track/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await getShipmentTracking(id);
      res.json(result);
    } catch (err: any) {
      console.error('Tracking API error:', err);
      res.status(500).json({
        success: false,
        trackingId: req.params.id,
        carrier: 'Ekart Logistics / Flipkart',
        status: 'UNKNOWN',
        expectedDeliveryDate: null,
        currentLocation: null,
        lastUpdated: new Date().toISOString(),
        timeline: [],
        directTrackingUrl: 'https://ekartlogistics.com/',
        error: err.message || 'Server error while checking parcel tracking'
      });
    }
  });

  // Primary Shipment Tracking Endpoint (POST)
  app.post('/api/track', async (req: Request, res: Response) => {
    try {
      const { trackingId } = req.body;
      const result = await getShipmentTracking(trackingId || '');
      res.json(result);
    } catch (err: any) {
      console.error('Tracking API POST error:', err);
      res.status(500).json({
        success: false,
        trackingId: req.body?.trackingId || '',
        carrier: 'Ekart Logistics / Flipkart',
        status: 'UNKNOWN',
        expectedDeliveryDate: null,
        currentLocation: null,
        lastUpdated: new Date().toISOString(),
        timeline: [],
        directTrackingUrl: 'https://ekartlogistics.com/',
        error: err.message || 'Server error while checking parcel tracking'
      });
    }
  });

  // Mount Vite middlewares in development or serve static assets in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Flipkart Tracking Logistics Server active on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
