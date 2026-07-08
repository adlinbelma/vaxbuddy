module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    const body = await readBody(request);
    const parsedBody = body ? JSON.parse(body) : {};
    const { id, name, dob, avatar, photo_url, vaccineUpdates } = parsedBody;

    if (!id) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'id is required'
      }));
    }

    const updates = [];
    if (name !== undefined) updates.push(`name = '${esc(name)}'`);
    if (dob !== undefined) updates.push(`dob = '${esc(dob)}'`);
    if (avatar !== undefined) updates.push(`avatar = '${esc(avatar)}'`);
    if (photo_url !== undefined) updates.push(photo_url === null ? `photo_url = NULL` : `photo_url = '${esc(photo_url)}'`);

    if (updates.length === 0 && (!vaccineUpdates || vaccineUpdates.length === 0)) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'At least one field to update is required'
      }));
    }

    console.log('[updateProfile] Updating profile id:', id);

    const apiBase = process.env.X_ZOHO_CATALYST_CONSOLE_URL || 'https://api.catalyst.zoho.in';
    const projectId = request.headers['x-zc-projectid'];
    const adminToken = request.headers['x-zc-admin-cred-token'];
    const secretKey = request.headers['x-zc-project-secret-key'];

    // Update profile fields
    if (updates.length > 0) {
      const updateQuery = `UPDATE profiles SET ${updates.join(', ')} WHERE ROWID = ${id}`;
      console.log('[updateProfile] Profile query:', updateQuery);
      try {
        await catalystZCQL(apiBase, projectId, adminToken, secretKey, updateQuery);
      } catch (updateError) {
        console.error('[updateProfile] Profile update error:', JSON.stringify(updateError, null, 2));
        throw updateError;
      }
    }

    // Update vaccine due dates if DOB changed
    if (vaccineUpdates && vaccineUpdates.length > 0) {
      console.log('[updateProfile] Updating', vaccineUpdates.length, 'vaccine due dates');
      for (const v of vaccineUpdates) {
        if (!v.id || !v.due_date) continue;
        const vaccineQuery = `UPDATE vaccines SET due_date = '${esc(v.due_date)}' WHERE ROWID = ${v.id}`;
        try {
          await catalystZCQL(apiBase, projectId, adminToken, secretKey, vaccineQuery);
        } catch (vaccineError) {
          console.error('[updateProfile] Vaccine update error for id', v.id, ':', JSON.stringify(vaccineError, null, 2));
          // Continue updating remaining vaccines
        }
      }
    }

    // Fetch updated profile
    const selectQuery = `SELECT * FROM profiles WHERE ROWID = ${id}`;
    let updatedProfile;
    try {
      const result = await catalystZCQL(apiBase, projectId, adminToken, secretKey, selectQuery);
      updatedProfile = (result[0] && result[0].profiles) ? result[0].profiles : result[0];
    } catch (fetchError) {
      console.error('[updateProfile] Fetch error after update:', JSON.stringify(fetchError, null, 2));
      response.statusCode = 200;
      return response.end(JSON.stringify({ success: true, data: { ROWID: id } }));
    }

    console.log('[updateProfile] Done:', JSON.stringify(updatedProfile));

    response.statusCode = 200;
    response.end(JSON.stringify({
      success: true,
      data: updatedProfile
    }));

  } catch (error) {
    console.error('[updateProfile] Error:', JSON.stringify(error, null, 2), error);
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
