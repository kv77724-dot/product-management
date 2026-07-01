'use strict';

const { pipeline } = require('stream');
const { format } = require('fast-csv');
const reportRepository = require('./report.repository');
const logger = require('../../config/logger');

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

  req.on('close', () => {
    if (!res.writableEnded) dbStream.destroy();
  });

  return new Promise((resolve, reject) => {
    pipeline(dbStream, csvStream, res, (err) => {
      release();
      if (err) {
        logger.error({ err }, 'CSV report stream failed');

        if (!res.headersSent) return reject(err);
        if (!res.writableEnded) res.destroy(err);
        return resolve();
      }
      resolve();
    });
  });
}

module.exports = { streamProductReport };
