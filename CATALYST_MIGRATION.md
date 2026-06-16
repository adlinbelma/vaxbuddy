# VaxBuddy Catalyst-Only Migration Complete

## Changes Made

### ✅ Removed Supabase
- Removed Supabase script imports
- Removed Supabase client initialization (`createClient()`)
- Removed all Supabase fallback code
- All database queries now use Catalyst API endpoints

### ✅ Authentication
- Authentication now uses **Catalyst-only** (`catalyst.auth`)
- Login page shows Catalyst embedded login iframe
- Uses `catalyst.auth.signIn("catalyst-login")` pattern
- Session management through Catalyst auth state changes

### ✅ Database Operations
All database functions now call Catalyst serverless API endpoints:

**Read Operations:**
- `GET /api/profiles?user_id={uid}` - Get user profiles
- `GET /api/vaccines?profile_id={pid}` - Get profile vaccines

**Create Operations:**
- `POST /api/create-profile` - Create new profile with initial IAP vaccines
- `POST /api/create-vaccine` - Add custom vaccine
- `POST /api/migrate-local-data` - Migrate local device data

**Update Operations:**
- `PUT /api/update-profile` - Update profile info, recalculate vaccine dates
- `PUT /api/update-vaccine` - Mark vaccine as done/undone, update details

**Delete Operations:**
- `DELETE /api/delete-profile` - Delete profile and all vaccines
- `DELETE /api/delete-vaccine` - Delete vaccine

### ✅ File Storage
- Photos now upload to Catalyst File Store via `/api/upload-photo`
- Returns direct accessible URLs (no signed URLs needed)
- Profile photos and vaccine injection photos use File Store

### ✅ Removed Code
- All `sb.from()` database queries
- All `sb.storage` file operations
- All `sb.auth` fallback code
- Supabase signed URL generation

---

## Next Steps: Create Catalyst Serverless Functions

The frontend is now ready for Catalyst deployment. You need to create these serverless functions:

### 1. `/api/profiles` (GET)
```javascript
// Query: SELECT * FROM profiles WHERE user_id = ?
// Return: { data: [...profiles], error: null }
```

### 2. `/api/vaccines` (GET)
```javascript
// Query: SELECT * FROM vaccines WHERE profile_id = ?
// Return: { data: [...vaccines], error: null }
```

### 3. `/api/create-profile` (POST)
```javascript
// Body: { id, user_id, name, dob, avatar, photo_url, vaccines: [...] }
// Insert profile + all vaccines
// Return: { success: true }
```

### 4. `/api/update-profile` (PUT)
```javascript
// Body: { id, name, dob, avatar, photo_url, vaccineUpdates: [...] }
// Update profile + vaccine due dates
// Return: { success: true }
```

### 5. `/api/delete-profile` (DELETE)
```javascript
// Body: { id }
// Delete profile + all vaccines
// Return: { success: true }
```

### 6. `/api/create-vaccine` (POST)
```javascript
// Body: { id, profile_id, user_id, name, due_date, notes, done, custom }
// Insert vaccine
// Return: { success: true }
```

### 7. `/api/update-vaccine` (PUT)
```javascript
// Body: { id, done, done_date, notes, ... }
// Update vaccine
// Return: { success: true }
```

### 8. `/api/delete-vaccine` (DELETE)
```javascript
// Body: { id }
// Delete vaccine
// Return: { success: true }
```

### 9. `/api/upload-photo` (POST - FormData)
```javascript
// Body: FormData with file + userId
// Upload to File Store bucket
// Return: { fileUrl: "https://..." }
```

### 10. `/api/migrate-local-data` (POST)
```javascript
// Body: { user_id, profiles: [...] }
// Bulk insert profiles and vaccines
// Return: { success: true }
```

---

## Deployment Checklist

- [ ] Create Catalyst serverless functions for all 10 API endpoints
- [ ] Ensure ZCQL queries work in Catalyst Data Store
- [ ] Test File Store uploads and direct URL access
- [ ] Deploy app to Catalyst Web Client Hosting
- [ ] Test login flow with Catalyst embedded login
- [ ] Verify all operations work end-to-end

---

## Key Architecture

```
┌─────────────────────────────────────┐
│        VaxBuddy React App           │
│    (Catalyst-only, No Supabase)     │
└────────┬──────────────────┬─────────┘
         │                  │
    ┌────▼─────┐     ┌──────▼────────┐
    │  Catalyst │     │ Catalyst API  │
    │   Auth    │     │ Endpoints (/api) 
    │           │     │                │
    └───────────┘     └────────┬───────┘
                               │
                    ┌──────────┼──────────┐
                    │          │          │
            ┌───────▼──┐ ┌────▼───┐ ┌───▼──────┐
            │ Data     │ │ File   │ │ Serverless
            │ Store    │ │ Store  │ │ Functions
            │ (ZCQL)   │ │ (Stratus)
            └──────────┘ └────────┘ └──────────┘
```

---

## Testing on Localhost

⚠️ **Note:** The Catalyst SDK (`/__catalyst/sdk/init.js`) only initializes when deployed to Catalyst infrastructure. On localhost, you'll see:
- Catalyst SDK not available warnings in console
- Login page will not auto-initialize
- You must deploy to test full functionality

## Production Deployment

When deploying to Catalyst:
1. The SDK initializes automatically
2. Embedded login iframe appears in login page
3. After login, redirect happens per `client-package.json` login_redirect
4. All API calls go to your Catalyst serverless functions
5. Photos stored in File Store with direct URLs
