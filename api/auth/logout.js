'use strict';
const { handleApi } = require('../../lib/backend');

module.exports = (req, res) => handleApi(req, res).catch(() => {
  res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, error: 'Erro interno.' }));
});
