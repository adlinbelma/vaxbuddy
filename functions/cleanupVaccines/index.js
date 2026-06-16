module.exports = async (request, response) => {
  response.setHeader('Content-Type', 'application/json');

  try {
    const catalyst = require('zcatalyst-sdk-node');
    const app = catalyst.initialize(request);
    const zcql = app.zcql();

    // Delete ALL vaccines from the table
    const query = `DELETE FROM vaccines`;

    console.log('[cleanup] Deleting all vaccines...');
    const result = await zcql.executeZCQLQuery(query);
    console.log('[cleanup] Delete result:', JSON.stringify(result));

    response.statusCode = 200;
    response.end(JSON.stringify({
      success: true,
      message: 'All vaccines deleted',
      result: result
    }));

  } catch (error) {
    response.statusCode = 500;
    response.end(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
};
