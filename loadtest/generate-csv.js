'use strict';

/**
 * Generates a products CSV for load testing, streamed to disk (flat memory).
 *
 *   node loadtest/generate-csv.js --rows 1000000 --invalid 0.05 --out loadtest/data/products.csv
 *
 * Flags:
 *   --rows     number of data rows (default 50000)
 *   --invalid  fraction of rows that are intentionally invalid (default 0.05)
 *   --out      output path (default loadtest/data/products.csv)
 */

const fs = require('fs');
const path = require('path');

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

const ROWS = parseInt(arg('rows', '50000'), 10);
const INVALID = parseFloat(arg('invalid', '0.05'));
const OUT = path.resolve(arg('out', path.join(__dirname, 'data', 'products.csv')));

const CATEGORIES = [
  'Electronics', 'Accessories', 'Cables', 'Displays',
  'Audio', 'Storage', 'Peripherals', 'Networking',
];

// Deterministic pseudo-random so runs are reproducible without Math.random bias.
let seed = 123456789;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const ws = fs.createWriteStream(OUT);
  const write = (s) =>
    new Promise((resolve) => {
      if (!ws.write(s)) ws.once('drain', resolve);
      else resolve();
    });

  await write('productName,price,imageUrl,categoryName\n');

  let invalidCount = 0;
  for (let i = 1; i <= ROWS; i++) {
    const cat = CATEGORIES[i % CATEGORIES.length];
    let line;
    if (rand() < INVALID) {
      invalidCount++;
      switch (i % 3) {
        case 0: // negative price
          line = `Product ${i},-5,https://cdn.example.com/p${i}.jpg,${cat}\n`;
          break;
        case 1: // missing product name
          line = `,9.99,https://cdn.example.com/p${i}.jpg,${cat}\n`;
          break;
        default: // non-numeric price (image left blank, which is valid)
          line = `Product ${i},notanumber,,${cat}\n`;
      }
    } else {
      const price = (rand() * 1000).toFixed(2);
      line = `Product ${i},${price},https://cdn.example.com/p${i}.jpg,${cat}\n`;
    }
    await write(line);
    if (i % 100000 === 0) process.stdout.write(`  generated ${i}/${ROWS}\r`);
  }

  await new Promise((resolve) => ws.end(resolve));
  const mb = (fs.statSync(OUT).size / 1048576).toFixed(1);
  console.log(`\n✓ Wrote ${ROWS} rows (${invalidCount} invalid, ~${(INVALID * 100).toFixed(0)}%) → ${OUT} (${mb} MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
