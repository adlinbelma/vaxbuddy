module.exports = async (request, response) => {
  response.setHeader('Content-Type', 'application/json');

  try {
    const fs = require('fs');
    const path = require('path');
    const readline = require('readline');
    const catalyst = require('zcatalyst-sdk-node');

    const app = catalyst.initialize(request);
    const zcql = app.zcql();

    const csvPath = path.join(__dirname, 'vaccines_rows.csv');

    let lineCount = 0;
    let imported = 0;
    let failed = 0;
    const errors = [];
    const maxRows = 50; // Process max 50 rows per call

    const rl = readline.createInterface({
      input: fs.createReadStream(csvPath),
      crlfDelay: Infinity
    });

    for await (const line of rl) {
      if (!line.trim()) continue;

      lineCount++;
      if (lineCount === 1) continue; // Skip header

      // Stop after maxRows to avoid timeout
      if (imported >= maxRows) {
        console.log('[import] Reached batch limit of', maxRows, 'rows');
        break;
      }

      try {
        const fields = parseCSV(line);

        const id = fields[0]?.trim() || '';
        const profileId = fields[1]?.trim() || '';
        const userId = fields[2]?.trim() || '';
        const name = fields[3]?.trim() || '';
        const dueDate = fields[4]?.trim() || '';
        const done = (fields[5]?.trim() || 'false').toLowerCase() === 'true';
        const doneDate = fields[6]?.trim() || '';
        const reminderSet = (fields[7]?.trim() || 'false').toLowerCase() === 'true';
        const notes = fields[8]?.trim() || '';
        const ageMonths = fields[9]?.trim() || '';
        const custom = (fields[10]?.trim() || 'false').toLowerCase() === 'true';
        const photos = fields[13]?.trim() || '';

        if (!id || !profileId || !userId || !name || !dueDate) {
          failed++;
          continue;
        }

        // Build query with all fields
        let query = `INSERT INTO vaccines (id, profile_id, user_id, name, due_date, done, custom`;

        let valuesPart = `'${id}', '${profileId}', '${userId}', '${name}', '${dueDate}', ${done}, ${custom}`;

        if (doneDate) {
          query += `, done_date`;
          valuesPart += `, '${doneDate}'`;
        }

        if (reminderSet) {
          query += `, reminder_set`;
          valuesPart += `, true`;
        }

        if (notes) {
          query += `, notes`;
          // Properly escape the notes field
          const escapedNotes = notes.replace(/'/g, "''");
          valuesPart += `, '${escapedNotes}'`;
        }

        if (ageMonths) {
          const ageInt = parseInt(ageMonths);
          if (!isNaN(ageInt)) {
            query += `, age_months`;
            valuesPart += `, ${ageInt}`;
          }
        }

        if (photos) {
          query += `, photos`;
          // Properly escape the photos field
          const escapedPhotos = photos.replace(/'/g, "''");
          valuesPart += `, '${escapedPhotos}'`;
        }

        query += `) VALUES (${valuesPart})`;

        await zcql.executeZCQLQuery(query);
        imported++;

      } catch (err) {
        failed++;
        if (errors.length < 10) {
          errors.push(`Row ${lineCount}: ${err.message.substring(0, 70)}`);
        }
      }
    }

    response.statusCode = 200;
    response.end(JSON.stringify({
      success: true,
      imported: imported,
      failed: failed,
      rowsProcessed: lineCount - 1,
      message: `Batch import: ${imported} rows with ALL data (photos, notes, etc) - Call again to import more`,
      nextCall: imported >= maxRows ? 'Import is in batches of 50. Call this endpoint again to continue.' : 'All data imported',
      errors: errors
    }));

  } catch (error) {
    response.statusCode = 500;
    response.end(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
};

function parseCSV(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current);
  return result;
}
