import type { Request, Response } from 'express';
import { getShipmentTracking } from '../src/server/trackingService.js';

export default async function handler(req: Request, res: Response) {
  const trackingId = (req.query.id || req.body?.trackingId || '') as string;
  if (!trackingId) {
    return res.status(400).json({
      success: false,
      status: 'NOT FOUND',
      message: 'Tracking ID is required'
    });
  }

  try {
    const result = await getShipmentTracking(trackingId);
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      status: 'UNKNOWN',
      message: error.message || 'Error querying tracking data'
    });
  }
}
