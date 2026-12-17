import { handleNotifyRequest } from '../server/notifyHandler.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    const result = await handleNotifyRequest({
      method: req.method,
      headers: req.headers || {},
    });
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
    return res.status(result.status).json(result.body);
  }

  let rawBody;
  let parsedBody;

  if (req.body && typeof req.body === 'object') {
    parsedBody = req.body;
  } else if (typeof req.body === 'string') {
    rawBody = req.body;
  } else if (typeof req.on === 'function') {
    rawBody = await new Promise((resolve) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 1024) {
          resolve(data);
        }
      });
      req.on('end', () => resolve(data));
      req.on('error', () => resolve(''));
    });
  } else {
    rawBody = '';
  }

  const result = await handleNotifyRequest({
    method: req.method,
    headers: req.headers || {},
    rawBody,
    parsedBody,
  });

  for (const [k, v] of Object.entries(result.headers)) {
    res.setHeader(k, v);
  }
  return res.status(result.status).json(result.body);
}
