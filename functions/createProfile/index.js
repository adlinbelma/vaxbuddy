module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    // Read and parse request body
    const body = await readBody(request);
    const parsedBody = body ? JSON.parse(body) : {};
    const { userId, name, dob, avatar, photo_url, vaccines } = parsedBody;

    // Validate required fields
    if (!userId || !name) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'userId and name are required'
      }));
    }

    console.log('[createProfile] Creating profile for userId:', userId);

    const apiBase = process.env.X_ZOHO_CATALYST_CONSOLE_URL || 'https://api.catalyst.zoho.in';
    const projectId = request.headers['x-zc-projectid'];
    const adminToken = request.headers['x-zc-admin-cred-token'];
    const secretKey = request.headers['x-zc-project-secret-key'];

    console.log('[createProfile] API base:', apiBase, '| project:', projectId);

    // Insert profile via ZCQL
    const profileCols = ['user_id', 'name'];
    const profileVals = [`'${esc(userId)}'`, `'${esc(name)}'`];
    if (dob) { profileCols.push('dob'); profileVals.push(`'${esc(dob)}'`); }
    if (avatar) { profileCols.push('avatar'); profileVals.push(`'${esc(avatar)}'`); }

    const profileQuery = `INSERT INTO profiles (${profileCols.join(', ')}) VALUES (${profileVals.join(', ')})`;
    console.log('[createProfile] Inserting profile with data:', JSON.stringify({ user_id: userId, name, dob, avatar }));

    let insertedProfile;
    try {
      const result = await catalystZCQL(apiBase, projectId, adminToken, secretKey, profileQuery);
      console.log('[createProfile] Insert response:', JSON.stringify(result));
      insertedProfile = (result[0] && result[0].profiles) ? result[0].profiles : result[0];
    } catch (insertError) {
      console.error('[createProfile] Insert error:', JSON.stringify(insertError, null, 2), insertError);
      throw insertError;
    }

    const profileROWID = insertedProfile?.ROWID;

    if (!profileROWID) {
      console.error('[createProfile] No ROWID in response:', JSON.stringify(insertedProfile));
      response.statusCode = 500;
      return response.end(JSON.stringify({
        success: false,
        error: 'Failed to retrieve created profile'
      }));
    }

    console.log('[createProfile] Profile created with ROWID:', profileROWID);

    // Prepare vaccines
    let vaccinesToInsert;
    if (vaccines && Array.isArray(vaccines) && vaccines.length > 0) {
      vaccinesToInsert = vaccines;
    } else {
      vaccinesToInsert = generateDefaultIAPSchedule(profileROWID, userId);
    }

    console.log('[createProfile] Inserting', vaccinesToInsert.length, 'vaccines');

    // Insert all vaccines in a single multi-row ZCQL INSERT
    let insertedVaccines = [];
    if (vaccinesToInsert.length > 0) {
      try {
        const cols = ['profile_id', 'user_id', 'name', 'due_date', 'done', 'custom', 'age_months', 'notes'];
        const valueRows = vaccinesToInsert.map(v =>
          `('${profileROWID}', '${esc(userId)}', '${esc(v.name)}', '${esc(v.due_date)}', false, ${v.custom ? 'true' : 'false'}, ${v.age_months != null ? v.age_months : 0}, '${esc(v.notes || '')}')`
        );
        const multiInsertQuery = `INSERT INTO vaccines (${cols.join(', ')}) VALUES ${valueRows.join(', ')}`;
        console.log('[createProfile] Multi-row insert query (first row):', multiInsertQuery.substring(0, 200));
        const result = await catalystZCQL(apiBase, projectId, adminToken, secretKey, multiInsertQuery);
        insertedVaccines = Array.isArray(result) ? result.map(r => r.vaccines || r).filter(Boolean) : [];
        console.log('[createProfile] Vaccines inserted:', insertedVaccines.length);
      } catch (vaccineError) {
        console.error('[createProfile] Vaccine insert error:', JSON.stringify(vaccineError, null, 2));
        console.warn('[createProfile] Proceeding without vaccines');
      }
    }

    // Return created profile
    response.statusCode = 201;
    response.end(JSON.stringify({
      success: true,
      data: {
        ROWID: profileROWID,
        user_id: userId,
        name: name,
        dob: dob || null,
        avatar: avatar || null,
        photo_url: photo_url || null,
        CREATEDTIME: insertedProfile?.CREATEDTIME,
        MODIFIEDTIME: insertedProfile?.MODIFIEDTIME,
        vaccines: insertedVaccines.length > 0 ? insertedVaccines : vaccinesToInsert.map(v => ({
          profile_id: profileROWID,
          user_id: userId,
          name: v.name,
          due_date: v.due_date,
          age_months: v.age_months,
          done: false,
          done_date: null,
          custom: v.custom || false,
          notes: v.notes || null
        }))
      }
    }));

  } catch (error) {
    console.error('[createProfile] Error:', JSON.stringify(error, null, 2), error);
    response.statusCode = 500;
    response.end(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
};

// Default IAP Vaccination Schedule
function generateDefaultIAPSchedule(profileROWID, userId) {
  return [
    { name: 'BCG', due_date: '0 months', age_months: 0, custom: false },
    { name: 'Hepatitis B (birth dose)', due_date: '0 months', age_months: 0, custom: false },
    { name: 'OPV (0)', due_date: '0 months', age_months: 0, custom: false },
    { name: 'DTP + Hib + IPV (1st)', due_date: '6 weeks', age_months: 1.5, custom: false },
    { name: 'Rotavirus (1st dose)', due_date: '6 weeks', age_months: 1.5, custom: false },
    { name: 'PCV (1st)', due_date: '6 weeks', age_months: 1.5, custom: false },
    { name: 'OPV (1st dose)', due_date: '6 weeks', age_months: 1.5, custom: false },
    { name: 'DTP + Hib + IPV (2nd)', due_date: '10 weeks', age_months: 2.5, custom: false },
    { name: 'Rotavirus (2nd dose)', due_date: '10 weeks', age_months: 2.5, custom: false },
    { name: 'PCV (2nd)', due_date: '10 weeks', age_months: 2.5, custom: false },
    { name: 'OPV (2nd dose)', due_date: '10 weeks', age_months: 2.5, custom: false },
    { name: 'DTP + Hib + IPV (3rd)', due_date: '14 weeks', age_months: 3.5, custom: false },
    { name: 'Rotavirus (3rd dose)', due_date: '14 weeks', age_months: 3.5, custom: false },
    { name: 'PCV (3rd)', due_date: '14 weeks', age_months: 3.5, custom: false },
    { name: 'OPV (3rd dose)', due_date: '14 weeks', age_months: 3.5, custom: false },
    { name: 'Hepatitis B (booster)', due_date: '6 months', age_months: 6, custom: false },
    { name: 'DTP Booster 1 + IPV + Hib', due_date: '18 months', age_months: 15, custom: false },
    { name: 'MMR (1st dose)', due_date: '9-12 months', age_months: 9, custom: false },
    { name: 'Typhoid (1st dose)', due_date: '2-3 years', age_months: 24, custom: false },
    { name: 'Influenza (annual)', due_date: '6+ months', age_months: 6, custom: false }
  ];
}

// Insert rows via Catalyst Data Store REST API directly (bypasses SDK project resolution)
function catalystInsert(apiBase, projectId, adminToken, secretKey, tableName, rows) {
  return new Promise((resolve, reject) => {
    const https = require('https');
    const payload = JSON.stringify(rows);
    const url = new URL(`/baas/v1/project/${projectId}/table/${tableName}/row`, apiBase);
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
          const json = JSON.parse(data);
          if (res.statusCode >= 400) return reject(json);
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

// Execute a ZCQL query via Catalyst REST API directly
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

// Escape single quotes for ZCQL string literals
function esc(val) {
  return (val + '').replace(/'/g, "''");
}

// Read request body from stream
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

    request.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1048576) {
        cleanup();
        reject(new Error('Request body too large'));
      }
    });

    request.on('end', () => {
      cleanup();
      resolve(data);
    });

    request.on('error', (err) => {
      cleanup();
      reject(err);
    });

    timeout = setTimeout(() => {
      cleanup();
      resolve(data || '');
    }, 10000);
  });
}
