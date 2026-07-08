module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    const body = await readBody(request);
    const parsedBody = body ? JSON.parse(body) : {};
    const { id } = parsedBody;

    if (!id) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'id is required'
      }));
    }

    console.log('[deleteProfile] Deleting profile id:', id);

    const apiBase = process.env.X_ZOHO_CATALYST_CONSOLE_URL || 'https://api.catalyst.zoho.in';
    const projectId = request.headers['x-zc-projectid'];
    const adminToken = request.headers['x-zc-admin-cred-token'];
    const secretKey = request.headers['x-zc-project-secret-key'];

    // Delete vaccines first (child rows)
    const deleteVaccinesQuery = `DELETE FROM vaccines WHERE profile_id = '${id}'`;
    console.log('[deleteProfile] Deleting vaccines for profile_id:', id);
    try {
      await catalystZCQL(apiBase, projectId, adminToken, secretKey, deleteVaccinesQuery);
    } catch (vaccineDeleteError) {
      console.error('[deleteProfile] Vaccine delete error:', JSON.stringify(vaccineDeleteError, null, 2));
      throw vaccineDeleteError;
    }

    // Delete the profile
    const deleteProfileQuery = `DELETE FROM profiles WHERE ROWID = ${id}`;
    console.log('[deleteProfile] Deleting profile ROWID:', id);
    try {
      await catalystZCQL(apiBase, projectId, adminToken, secretKey, deleteProfileQuery);
    } catch (profileDeleteError) {
      console.error('[deleteProfile] Profile delete error:', JSON.stringify(profileDeleteError, null, 2));
      throw profileDeleteError;
    }

    console.log('[deleteProfile] Profile and vaccines deleted successfully');

    response.statusCode = 200;
    response.end(JSON.stringify({
      success: true,
      message: 'Profile deleted successfully'
    }));

  } catch (error) {
    console.error('[deleteProfile] Error:', JSON.stringify(error, null, 2), error);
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
