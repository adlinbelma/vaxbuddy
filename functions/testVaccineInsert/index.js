module.exports = async (request, response) => {
  try {
    response.setHeader('Content-Type', 'application/json');

    const catalyst = require('zcatalyst-sdk-node');
    const app = catalyst.initialize(request);
    const zcql = app.zcql();

    console.log('[testVaccineInsert] Testing vaccine table with single record insert');

    // Test data from the CSV
    const vaccineId = 'test-vaccine-' + Date.now();
    const profileId = '04a44d66-1b3a-44c9-b9d7-038578ca367f';
    const userId = '47809000000022007';
    const name = 'Test Vaccine - MMR';

    // Try INSERT with mandatory fields
    const dueDate = '2026-12-31';
    const query = `INSERT INTO vaccines (id, profile_id, user_id, name, due_date, done, custom) VALUES ('${vaccineId}', '${profileId}', '${userId}', '${name}', '${dueDate}', false, true)`;

    console.log('[testVaccineInsert] Executing query:', query);
    const result = await zcql.executeZCQLQuery(query);
    console.log('[testVaccineInsert] Result:', JSON.stringify(result));

    response.statusCode = 200;
    response.end(JSON.stringify({
      success: true,
      message: 'Test vaccine inserted successfully',
      vaccineId: vaccineId,
      result: result
    }));

  } catch (error) {
    console.error('[testVaccineInsert] Error:', error.message, error.stack);
    response.statusCode = 500;
    response.end(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
};
