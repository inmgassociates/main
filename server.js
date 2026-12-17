const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = __dirname;
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const maxRequestBytes = 16 * 1024;
const maxMessageLength = 4000;
const rateLimitWindowMs =10* 60 * 1000;
const maxRequestsPerWindow = 5;
const contactRequestsByAddress = new Map();
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxRequestBytes) {
      tooLarge = true;
    } else if (!tooLarge) {
      chunks.push(chunk);
    }
  }

  if (tooLarge) {
    const error = new Error('Request body is too large.');
    error.status = 413;
    throw error;
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.status = 400;
    throw error;
  }
}

function allowRequest(address, requests) {
  const now = Date.now();
  for (const [key, requestWindow] of requests) {
    if (now - requestWindow.startedAt >= rateLimitWindowMs) {
      requests.delete(key);
    }
  }

  const requestWindow = requests.get(address);
  if (!requestWindow || now - requestWindow.startedAt >= rateLimitWindowMs) {
    requests.set(address, { startedAt: now, count: 1 });
    return true;
  }
  if (requestWindow.count >= maxRequestsPerWindow) return false;

  requestWindow.count += 1;
  return true;
}

async function handleContact(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return sendJson(response, 405, { error: 'Use POST to send a contact request.' });
  }

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return sendJson(response, 503, {
      error: 'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.'
    });
  }

  let supabaseUrl;
  try {
    supabaseUrl = new URL(process.env.SUPABASE_URL);
  } catch {
    return sendJson(response, 503, { error: 'Supabase is not configured correctly.' });
  }
  const isLocalHttp = supabaseUrl.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(supabaseUrl.hostname);
  if ((supabaseUrl.protocol !== 'https:' && !isLocalHttp) || supabaseUrl.username ||
      supabaseUrl.password || supabaseUrl.pathname !== '/' || supabaseUrl.search || supabaseUrl.hash) {
    console.error('Supabase URL must be an HTTPS project URL without credentials or a path.');
    return sendJson(response, 503, { error: 'Supabase is not configured correctly.' });
  }
  const destination = new URL('/rest/v1/contact_submissions', supabaseUrl);

  const address = request.socket.remoteAddress || 'unknown';
  if (!allowRequest(address, contactRequestsByAddress)) {
    response.setHeader('Retry-After', String(Math.ceil(rateLimitWindowMs / 1000)));
return sendJson(response, 429, {
  error: 'Too many contact requests. Please wait 10 minutes and try again.'
});  }

  let payload;
  try {
    const contentLength = Number(request.headers['content-length'] || 0);
    if (contentLength > maxRequestBytes) {
      request.resume();
      return sendJson(response, 413, { error: 'Contact request is too large.' });
    }
    payload = await readJsonBody(request);
  } catch (error) {
    return sendJson(response, error.status || 400, { error: error.message });
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return sendJson(response, 400, { error: 'Contact request must be a JSON object.' });
  }


  const fields = [
  'name',
  'email',
  'country_code',
  'contact_number',
  'service',
  'message'
];
  if (fields.some(field => typeof payload[field] !== 'string' || !payload[field].trim())) {
    return sendJson(response, 400, { error: 'Complete all required contact form fields.' });
  }
  const contact = {
  name: payload.name.trim(),
  email: payload.email.trim(),
  country_code: payload.country_code.trim(),
  contact_number: payload.contact_number.trim(),
  service: payload.service.trim(),
  message: payload.message.trim(),
  privacyConsent: payload.privacyConsent === true
};
  if (
  contact.name.length > 200 ||
  contact.email.length > 254 ||
  contact.country_code.length > 10 ||
  contact.contact_number.length > 80 ||
  contact.service.length > 200 ||
  contact.message.length > maxMessageLength
) {
    return sendJson(response, 400, { error: 'One or more contact fields exceed the allowed length.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) {
    return sendJson(response, 400, { error: 'Enter a valid email address.' });
  }
  if (!contact.privacyConsent) {
    return sendJson(response, 400, { error: 'Please provide consent before submitting the form.' });
  }

  let upstream;
  try {
    upstream = await fetch(destination, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
        Prefer: 'return=representation'
},
      body: JSON.stringify({
        name: contact.name,
        email: contact.email,
        country_code: contact.country_code,
        contact_number: contact.contact_number,
        service: contact.service,
        message: contact.message,
        privacy_consent: contact.privacyConsent
}),
      signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    console.error('Supabase contact submission failed:', error.message);
    return sendJson(response, 502, { error: 'Could not deliver your message. Please try again.' });
  }

  if (!upstream.ok) {
    let upstreamDetails = '';
    try {
      upstreamDetails = await upstream.text();
    } catch {}
    console.error(`Supabase returned HTTP ${upstream.status} for a contact submission: ${upstreamDetails}`);
    return sendJson(response, 502, { error: 'Could not deliver your message. Please try again.' });
  }

  let insertedRows;
  try {
    insertedRows = await upstream.json();
  } catch {
    console.error('Supabase returned an invalid insert response.');
    return sendJson(response, 502, { error: 'Could not confirm your message was delivered. Please try again.' });
  }
  if (!Array.isArray(insertedRows) || insertedRows.length !== 1) {
    console.error('Supabase did not confirm exactly one inserted contact submission.');
    return sendJson(response, 502, { error: 'Could not confirm your message was delivered. Please try again.' });
  }

  return sendJson(response, 200, { ok: true });
}

async function serveStaticFile(request, response, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    return response.end('Method not allowed.');
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400);
    return response.end('Bad request.');
  }

  const relativePath = decodedPath.replace(/^[/\\]+/, '') || 'index.html';
  const filename = path.resolve(root, relativePath);
  if (!filename.startsWith(root + path.sep) ||
      path.basename(filename).toLowerCase() === 'server.js' ||
      relativePath.split(/[\\/]/).some(part => part.startsWith('.'))) {
    response.writeHead(404);
    return response.end('Not found.');
  }

  const contentType = contentTypes[path.extname(filename).toLowerCase()];
  if (!contentType) {
    response.writeHead(404);
    return response.end('Not found.');
  }

  try {
    const file = await fs.readFile(filename);
    response.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff'
    });
    return response.end(request.method === 'HEAD' ? undefined : file);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') {
      response.writeHead(404);
      return response.end('Not found.');
    }
    throw error;
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    if (requestUrl.pathname === '/api/contact') {
      return await handleContact(request, response);
    }
    return await serveStaticFile(request, response, requestUrl.pathname);
  } catch (error) {
    console.error('Request handler failed:', error.message);
    if (response.headersSent) {
      response.destroy();
    } else {
      sendJson(response, 500, { error: 'The server could not complete the request.' });
    }
  }
});

server.on('clientError', (error, socket) => {
  console.error('HTTP client error:', error.message);
  socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(port, host, () => {
  console.log(`MG Associates website ready at http://${host}:${port}`);
});

server.on('error', error => {
  console.error('Could not start the website server:', error.message);
  process.exitCode = 1;
});
