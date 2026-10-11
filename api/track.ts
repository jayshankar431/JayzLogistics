import type { IncomingMessage, ServerResponse } from 'http';
import { getShipmentTracking } from '../src/server/trackingService.js';

interface ApiRequest extends IncomingMessage {
  query?: Record<string, string | string[]>;
  body?: any;
}

interface ApiResponse extends ServerResponse {
  status: (statusCode: number) => ApiResponse;
  json: (body: any) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  // Parse tracking ID from query or body or URL
  let trackingId = '';
  if (req.query?.id) {
    trackingId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  } else if (req.body?.trackingId) {
    trackingId = req.body.trackingId;
  } else if (req.url) {
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      trackingId = urlObj.searchParams.get('id') || '';
    } catch {
      // ignore
    }
  }

  const sendJson = (statusCode: number, data: any) => {
    if (typeof res.status === 'function' && typeof res.json === 'function') {
      res.status(statusCode).json(data);
    } else {
      res.statusCode = statusCode;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    }
  };

  if (!trackingId) {
    return sendJson(400, {
      success: false,
      status: 'NOT FOUND',
      message: 'Tracking ID is required'
    });
  }

  try {
    const result = await getShipmentTracking(trackingId);
    return sendJson(200, result);
  } catch (error: any) {
    return sendJson(500, {
      success: false,
      status: 'UNKNOWN',
      message: error.message || 'Error querying tracking data'
    });
  }
}
