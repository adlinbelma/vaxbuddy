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

    // Initialize SDK with correct appName
    const catalyst = require('zcatalyst-sdk-node');
    const app = catalyst.initialize(request);
    const datastore = app.datastore();
    const profileTable = datastore.table('profiles');

    // Prepare profile data
    const profileData = {
      user_id: userId,
      name: name,
      dob: dob || null,
      avatar: avatar || null,
      photo_url: photo_url || null
    };

    console.log('[createProfile] Inserting profile with data:', JSON.stringify(profileData));

    // Insert profile using Table API
    let insertedProfile;
    try {
      insertedProfile = await profileTable.insertRow(profileData);
      console.log('[createProfile] Insert response:', JSON.stringify(insertedProfile));
    } catch (insertError) {
      console.error('[createProfile] Insert error:', JSON.stringify(insertError, null, 2), insertError);
      throw insertError;
    }

    const profileROWID = insertedProfile.ROWID;

    if (!profileROWID) {
      console.error('[createProfile] No ROWID in response');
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

    // Insert vaccines using Table API
    let insertedVaccines = [];
    if (vaccinesToInsert.length > 0) {
      try {
        const vaccineTable = datastore.table('vaccines');

        // Prepare vaccine records
        const vaccineRecords = vaccinesToInsert.map(v => ({
          profile_id: profileROWID,
          user_id: userId,
          name: v.name,
          due_date: v.due_date,
          age_months: v.age_months || null,
          done: false,
          done_date: null,
          custom: v.custom || false,
          notes: v.notes || null
        }));

        console.log('[createProfile] Inserting vaccine records');
        insertedVaccines = await vaccineTable.insertRows(vaccineRecords);
        console.log('[createProfile] Vaccines inserted successfully:', insertedVaccines.length);
      } catch (vaccineError) {
        console.error('[createProfile] Vaccine insert error:', vaccineError.message);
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
