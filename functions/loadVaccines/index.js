module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    let profileId;

    // Method 1: Try to get from request body (pre-parsed)
    if (request.body && typeof request.body === 'object' && request.body.profileId) {
      profileId = request.body.profileId;
      console.log('[loadVaccines] Got profileId from body object');
    }

    // Method 2: Try to get from headers
    if (!profileId && request.headers && request.headers['x-zc-profile-id']) {
      profileId = request.headers['x-zc-profile-id'];
      console.log('[loadVaccines] Got profileId from x-zc-profile-id header');
    }

    // Method 3: Read from body stream
    if (!profileId) {
      console.log('[loadVaccines] Attempting to read body from stream');
      const body = await readBody(request);
      if (body) {
        try {
          const parsed = JSON.parse(body);
          profileId = parsed.profileId;
          console.log('[loadVaccines] Got profileId from parsed body stream');
        } catch (e) {
          console.log('[loadVaccines] Failed to parse body stream:', e.message);
        }
      }
    }

    console.log('[loadVaccines] Final profileId:', profileId);

    if (!profileId) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'profileId required'
      }));
    }

    // Initialize SDK
    console.log('[loadVaccines] Initializing Catalyst SDK');
    const catalyst = require('zcatalyst-sdk-node');
    const app = catalyst.initialize(request);

    // Get ZCQL
    const zcql = app.zcql();

    // Execute query - Supabase equivalent with all available columns from Catalyst
    let query;
    if (profileId === 'all') {
      // Get all vaccines
      query = `SELECT ROWID, profile_id, user_id, name, due_date, done_date, done, notes, age_months, custom FROM vaccines LIMIT 0,300`;
      console.log('[loadVaccines] Executing ZCQL query for ALL vaccines');
    } else {
      // Get vaccines by profile_id - equivalent to Supabase query
      query = `SELECT ROWID, profile_id, user_id, name, due_date, done_date, done, notes, age_months, custom FROM vaccines WHERE profile_id = '${profileId}' LIMIT 0,300`;
      console.log('[loadVaccines] Executing ZCQL query for profileId:', profileId);
    }
    console.log('[loadVaccines] Query string:', query);

    const result = await zcql.executeZCQLQuery(query);
    console.log('[loadVaccines] Raw result:', JSON.stringify(result));

    // Extract vaccines from result
    let vaccines = [];
    if (Array.isArray(result)) {
      vaccines = result.map(item => item.vaccines).filter(v => v);
    } else if (result.content) {
      vaccines = result.content;
    }

    // Deduplicate by ID (remove duplicates from batch imports)
    const uniqueVaccines = Array.from(
      new Map(vaccines.map(v => [v.ROWID, v])).values()
    );

    // Map ROWID to id for React key matching
    const vaccinesWithIds = uniqueVaccines.map(v => ({
      ...v,
      id: v.ROWID
    }));

    console.log('[loadVaccines] Query returned', vaccines.length, 'vaccines,', vaccinesWithIds.length, 'unique');
    if (vaccinesWithIds.length > 0) {
      console.log('[loadVaccines] First vaccine:', JSON.stringify(vaccinesWithIds[0]));
    }

    response.statusCode = 200;
    response.end(JSON.stringify({ success: true, data: vaccinesWithIds }));

  } catch (error) {
    console.error('[loadVaccines] Error:', error.message, error.stack);
    response.statusCode = 500;
    response.end(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
};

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
      // Prevent memory issues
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

    // Timeout after 10 seconds
    timeout = setTimeout(() => {
      cleanup();
      resolve(data || '');
    }, 10000);
  });
}
