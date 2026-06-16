export default async (request, response) => {
  try {
    // Try multiple ways to get the authenticated user ID from Catalyst

    // Method 1: Check Catalyst-specific headers
    let userId = request.headers['x-catalyst-user-id'] ||
                 request.headers['x-user-id'] ||
                 request.headers['x-catalyst-org-user-id'];

    // Method 2: Check request context (common in Node.js backends)
    if (!userId && request.context?.user?.id) {
      userId = request.context.user.id;
    }

    // Method 3: Check request.user (common pattern)
    if (!userId && request.user?.id) {
      userId = request.user.id;
    }

    // Method 4: Check if Catalyst provides user info in a different way
    if (!userId && request.catalyst?.user?.id) {
      userId = request.catalyst.user.id;
    }

    // Log what we received for debugging
    console.log('[getCurrentUser] Headers:', Object.keys(request.headers).join(', '));
    console.log('[getCurrentUser] Request keys:', Object.keys(request).filter(k => !k.startsWith('_')).join(', '));
    console.log('[getCurrentUser] Retrieved userId:', userId);

    if (!userId) {
      console.error('[getCurrentUser] User not authenticated or ID not found');
      return response.status(401).json({
        error: 'User not authenticated',
        debug: {
          availableHeaders: Object.keys(request.headers).slice(0, 10).join(', '),
          availableRequestKeys: Object.keys(request).filter(k => !k.startsWith('_')).slice(0, 10).join(', ')
        }
      });
    }

    return response.status(200).json({
      success: true,
      data: {
        user_id: userId,
        userId: userId
      }
    });
  } catch (error) {
    console.error('[getCurrentUser] Error:', error);
    return response.status(500).json({
      error: 'Server error: ' + error.message
    });
  }
};
