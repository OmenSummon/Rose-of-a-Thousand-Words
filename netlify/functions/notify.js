import { handleNotifyRequest } from '../../server/notifyHandler.js';

export async function handler(event) {
  const result = await handleNotifyRequest({
    method: event.httpMethod,
    headers: event.headers || {},
    rawBody: event.body || '',
  });

  return {
    statusCode: result.status,
    headers: result.headers,
    body: JSON.stringify(result.body),
  };
}
