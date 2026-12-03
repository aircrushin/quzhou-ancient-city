const aiAgent = require('../ai-agent-server');

const MAX_BODY_BYTES = 2 * 1024 * 1024;

function readRequestJson(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return Promise.resolve(JSON.parse(req.body || '{}'));
    if (Buffer.isBuffer(req.body)) return Promise.resolve(JSON.parse(req.body.toString('utf8') || '{}'));
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on('data', chunk => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function resolveRouteAction(req) {
  if (req.query && typeof req.query.action === 'string') {
    return req.query.action.toLowerCase();
  }
  try {
    const parsed = new URL(req.url || '/api/ai-guide', 'http://localhost');
    const queryAction = parsed.searchParams.get('action');
    if (queryAction) return queryAction.toLowerCase();
    if (parsed.pathname.endsWith('/status')) return 'status';
    if (parsed.pathname.endsWith('/test')) return 'test';
  } catch {
    return '';
  }
  return '';
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const action = resolveRouteAction(req);

  if (req.method === 'GET' || action === 'status') {
    res.status(200).json(aiAgent.getStatusSummary());
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = await readRequestJson(req);
    if (action === 'test' || body?.action === 'test') {
      const result = await aiAgent.testProviderConnection(body.clientConfig);
      res.status(200).json(result);
      return;
    }
    const result = await aiAgent.handleAIGuideRequest(body);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
};
