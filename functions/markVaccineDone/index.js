module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    const body = await readBody(request);
    const parsedBody = body ? JSON.parse(body) : {};
    const { id, done, notes, done_date } = parsedBody;

    if (!id) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'id is required'
      }));
    }

    console.log('[markVaccineDone] Updating vaccine id:', id);

    const apiBase = process.env.X_ZOHO_CATALYST_CONSOLE_URL || 'https://api.catalyst.zoho.in';
    const projectId = request.headers['x-zc-projectid'];
    const adminToken = request.headers['x-zc-admin-cred-token'];
    const secretKey = request.headers['x-zc-project-secret-key'];

    const updates = [
      `done = ${done === true ? 'true' : 'false'}`,
      `notes = '${esc(notes || '')}'`,
      done_date ? `done_date = '${esc(done_date)}'` : `done_date = NULL`
    ];

    const updateQuery = `UPDATE vaccines SET ${updates.join(', ')} WHERE ROWID = ${id}`;
    console.log('[markVaccineDone] Query:', updateQuery.substring(0, 300));

    try {
      await catalystZCQL(apiBase, projectId, adminToken, secretKey, updateQuery);
    } catch (updateError) {
      console.error('[markVaccineDone] Update error:', JSON.stringify(updateError, null, 2));
      throw updateError;
    }

    console.log('[markVaccineDone] Vaccine marked done successfully');

    response.statusCode = 200;
    response.end(JSON.stringify({
      success: true,
      message: 'Vaccine marked as done'
    }));

  } catch (error) {
    console.error('[markVaccineDone] Error:', JSON.stringify(error, null, 2), error);
    response.statusCode = 500;
    response.end(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
};

function catalystZCQL(apiBase, projectId, adminToken, secretKey, query) {
  return new Promise((resolve, reject) => {
    const https = require('https');
    const payload = JSON.stringify({ query });
    const url = new URL(`/baas/v1/project/${projectId}/query`, apiBase);
    const options = {
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Authorization': `Zoho-oauthtoken ${adminToken}`,
        'X-ZC-PROJECT-SECRET-KEY': secretKey,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const safe = data.replace(/"ROWID"\s*:\s*(\d+)/g, '"ROWID":"$1"');
          const json = JSON.parse(safe);
          if (res.statusCode >= 400 || json.status === 'failure') return reject(json);
          resolve(json.data || []);
        } catch (e) {
          reject(new Error(`Failed to parse response: ${data}`));
        }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function esc(val) {
  return (val + '').replace(/'/g, "''");
}

async function readBody(request) {
  return new Promise((resolve, reject) => {
    let data = '';
    let timeout;

    const cleanup = () => {
      clearTimeout(timeout);
      request.removeAllListeners('data');
      request.removeAllListeners('end');
      request.removeAllListeners('error');
    };

    request.setEncoding('utf8');

    request.on('data', chunk => {
      data += chunk;
      if (data.length > 1048576) {
        cleanup();
        reject(new Error('Request body too large'));
      }
    });

    request.on('end', () => { cleanup(); resolve(data); });
    request.on('error', err => { cleanup(); reject(err); });

    timeout = setTimeout(() => { cleanup(); resolve(data || ''); }, 10000);
  });
}
