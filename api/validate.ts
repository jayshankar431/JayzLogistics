import type { IncomingMessage, ServerResponse } from 'http';
import { validateTrackingId } from '../src/server/trackingService.js';

interface ApiRequest extends IncomingMessage {
  query?: Record<string, string | string[]>;
  body?: any;
}

interface ApiResponse extends ServerResponse {
  status: (statusCode: number) => ApiResponse;
  json: (body: any) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  let rawId = '';
  if (req.query?.id) {
    rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  } else if (req.body?.id || req.body?.trackingId) {
    rawId = req.body.id || req.body.trackingId;
  } else if (req.url) {
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      rawId = urlObj.searchParams.get('id') || '';
    } catch {
      // ignore
    }
  }

  const result = validateTrackingId(rawId);

  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(200).json(result);
  } else {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result));
  }
}
