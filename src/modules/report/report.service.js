'use strict';

const { pipeline } = require('stream');
const { format } = require('fast-csv');
const reportRepository = require('./report.repository');
const logger = require('../../config/logger');

/**
 * Streams a product report as CSV directly from a PostgreSQL server-side cursor.
 *
 * Pipeline:  [pg-query-stream cursor]  →  [fast-csv format]  →  [res]
 *
 * Backpressure flows end-to-end: if the client downloads slowly, `res` fills,
 * which pauses the CSV transform, which pauses the DB cursor. Memory stays flat
 * regardless of how many rows the query matches — nothing is buffered in full.
 */
async function streamProductReport(filters, req, res) {
  const { client, stream: dbStream } = await reportRepository.openProductCursor(filters);

  const filename = `products-report-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');

  const csvStream = format({
    headers: ['productId', 'productName', 'price', 'imageUrl', 'categoryName', 'createdAt'],
    writeHeaders: true,
    transform: (row) => ({
      productId: row.productId,
      productName: row.productName,
      price: row.price != null ? Number(row.price).toFixed(2) : '',
      imageUrl: row.imageUrl || '',
      categoryName: row.categoryName,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    }),
  });

  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      client.release();
    }
  };

  // If the client cancels the download, stop reading from the DB immediately.
  req.on('close', () => {
    if (!res.writableEnded) dbStream.destroy();
  });

  return new Promise((resolve, reject) => {
    pipeline(dbStream, csvStream, res, (err) => {
      release();
      if (err) {
        logger.error({ err }, 'CSV report stream failed');
        // Headers/first chunk already sent — can't send a clean JSON error now.
        if (!res.headersSent) return reject(err);
        if (!res.writableEnded) res.destroy(err);
        return resolve(); // connection terminated; nothing more to do
      }
      resolve();
    });
  });
}

module.exports = { streamProductReport };
