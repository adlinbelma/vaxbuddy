module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    let userId;

    // Method 1: Try to get from request body (pre-parsed)
    if (request.body && typeof request.body === 'object' && request.body.userId) {
      userId = request.body.userId;
      console.log('[loadProfiles] Got userId from body object');
    }

    // Method 2: Try to get from headers (Catalyst puts user ID there)
    if (!userId && request.headers && request.headers['x-zc-user-id']) {
      userId = request.headers['x-zc-user-id'];
      console.log('[loadProfiles] Got userId from x-zc-user-id header');
    }

    // Method 3: Read from body stream
    if (!userId) {
      console.log('[loadProfiles] Attempting to read body from stream');
      const body = await readBody(request);
      if (body) {
        try {
          const parsed = JSON.parse(body);
          userId = parsed.userId;
          console.log('[loadProfiles] Got userId from parsed body stream');
        } catch (e) {
          console.log('[loadProfiles] Failed to parse body stream:', e.message);
        }
      }
    }

    console.log('[loadProfiles] Final userId:', userId);

    if (!userId) {
      response.statusCode = 400;
      return response.end(JSON.stringify({
        success: false,
        error: 'userId required'
      }));
    }

    // Initialize SDK
    console.log('[loadProfiles] Initializing Catalyst SDK');
    const catalyst = require('zcatalyst-sdk-node');
    const app = catalyst.initialize(request);

    // Get ZCQL
    const zcql = app.zcql();

    // Execute query - use CREATEDTIME column (Catalyst Data Store naming)
    const query = `SELECT ROWID, name, dob, avatar, photo_url, user_id FROM profiles WHERE user_id = '${userId}' ORDER BY CREATEDTIME LIMIT 0,300`;
    console.log('[loadProfiles] Executing ZCQL query');
    console.log('[loadProfiles] Query string:', query);
    console.log('[loadProfiles] Looking for userId type:', typeof userId, 'value:', userId);

    const result = await zcql.executeZCQLQuery(query);
    console.log('[loadProfiles] Raw result:', JSON.stringify(result));

    // IMPORTANT: Catalyst wraps results in a "profiles" key
    // Result format: [{"profiles": {...}}, {"profiles": {...}}]
    // So we need to extract the profiles property from each item
    let profiles = [];
    if (Array.isArray(result)) {
      profiles = result.map(item => item.profiles).filter(p => p);
    } else if (result.content) {
      profiles = result.content;
    }

    console.log('[loadProfiles] Query returned', profiles.length, 'profiles');
    if (profiles.length > 0) {
      console.log('[loadProfiles] First profile:', JSON.stringify(profiles[0]));
    }

    response.statusCode = 200;
    response.end(JSON.stringify({ success: true, data: profiles }));

  } catch (error) {
    console.error('[loadProfiles] Error:', error.message, error.stack);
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
