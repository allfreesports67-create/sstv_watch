'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const port = 4040 || 5050;
const channelsUrl = 'https://tim-streams.com/api/channels';
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};

http.createServer((request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, 'http://localhost').pathname;
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }

  const isWatchRoute = /^\/watch\/[^/]+(?:\/[^/]+)?\/?$/.test(pathname);
  if (pathname === '/api/channels') {
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' }).end('Method not allowed');
      return;
    }
    fetch(channelsUrl)
      .then(async upstream => {
        if (!upstream.ok) throw new Error(`Channel API request failed: ${upstream.status}`);
        const channels = await upstream.json();
        response.writeHead(200, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        }).end(JSON.stringify(channels));
      })
      .catch(error => {
        console.error(error);
        if (!response.headersSent) response.writeHead(502).end('Could not load channels');
      });
    return;
  }
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }
  const relativePath = isWatchRoute ? 'watch.html' : pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = path.resolve(root, relativePath);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found');
      return;
    }
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    }).end(content);
  });
}).listen(port, () => {
  console.log(`SSTV is running at http://localhost:${port}`);
});