# VaxBuddy - ZCQL Queries Guide

This guide contains all ZCQL queries needed for the Catalyst Data Store backend.

## Table Schema

### profiles table
```
- id: STRING (Primary Key)
- user_id: STRING (Foreign Key)
- name: STRING
- dob: DATE
- avatar: STRING
- photo_url: STRING (nullable)
- created_at: DATETIME
```

### vaccines table
```
- id: STRING (Primary Key)
- profile_id: STRING (Foreign Key to profiles)
- user_id: STRING (Foreign Key)
- name: STRING
- due_date: DATE (nullable)
- done_date: DATE (nullable)
- done: BOOLEAN
- custom: BOOLEAN
- notes: TEXT (nullable)
- age_months: INT (nullable)
- reminder_set: BOOLEAN
```

---

## 1. PROFILE QUERIES

### 1.1 Load All Profiles (Main Query)
**Supabase:**
```javascript
sb.from("profiles")
  .select("id,name,dob,avatar,photo_url,user_id")
  .eq("user_id", uid)
  .order("created_at")
```

**ZCQL:**
```sql
SELECT id, name, dob, avatar, photo_url, user_id FROM profiles WHERE user_id = '{userId}' ORDER BY created_at LIMIT 0,300
```

**Node.js Implementation:**
```javascript
const query = `SELECT id, name, dob, avatar, photo_url, user_id FROM profiles WHERE user_id = '${userId}' ORDER BY created_at LIMIT 0,300`;
const result = await zcql.executeZCQLQuery(query);
const profiles = result.content || [];
```

---

### 1.2 Create Profile
**Supabase:**
```javascript
sb.from("profiles").insert({
  id: uid(),
  user_id: session.user.id,
  name: p.name,
  dob: p.dob,
  avatar: p.avatar,
  photo_url: p.photo || null
})
```

**ZCQL:**
```sql
INSERT INTO profiles (id, user_id, name, dob, avatar, photo_url, created_at) VALUES ('{profileId}', '{userId}', '{name}', '{dob}', '{avatar}', '{photoUrl}', NOW())
```

**Node.js Implementation:**
```javascript
const query = `INSERT INTO profiles (id, user_id, name, dob, avatar, photo_url, created_at) VALUES ('${profileId}', '${userId}', '${name}', '${dob}', '${avatar}', '${photoUrl}', NOW())`;
const result = await zcql.executeZCQLQuery(query);
```

---

### 1.3 Update Profile
**Supabase:**
```javascript
sb.from("profiles").update({
  name: editProfile.name,
  dob: editProfile.dob,
  avatar: editProfile.avatar,
  photo_url: photoPath || editProfile.photo
}).eq("id", id)
```

**ZCQL:**
```sql
UPDATE profiles SET name = '{name}', dob = '{dob}', avatar = '{avatar}', photo_url = '{photoUrl}' WHERE id = '{profileId}'
```

**Node.js Implementation:**
```javascript
const query = `UPDATE profiles SET name = '${name}', dob = '${dob}', avatar = '${avatar}', photo_url = '${photoUrl}' WHERE id = '${profileId}'`;
const result = await zcql.executeZCQLQuery(query);
```

---

### 1.4 Delete Profile
**Supabase:**
```javascript
sb.from("profiles").delete().eq("id", id)
```

**ZCQL:**
```sql
DELETE FROM profiles WHERE id = '{profileId}'
```

**Note:** Also delete all vaccines for this profile:
```sql
DELETE FROM vaccines WHERE profile_id = '{profileId}'
```

**Node.js Implementation:**
```javascript
// Delete vaccines first
const deleteVaxQuery = `DELETE FROM vaccines WHERE profile_id = '${profileId}'`;
await zcql.executeZCQLQuery(deleteVaxQuery);

// Then delete profile
const deleteProfileQuery = `DELETE FROM profiles WHERE id = '${profileId}'`;
const result = await zcql.executeZCQLQuery(deleteProfileQuery);
```

---

## 2. VACCINE QUERIES

### 2.1 Load Vaccines for a Profile
**Supabase:**
```javascript
sb.from("vaccines")
  .select("id,profile_id,name,done,done_date,due_date,age_months,custom,notes,photos")
  .eq("profile_id", p.id)
```

**ZCQL:**
```sql
SELECT id, profile_id, name, done, done_date, due_date, age_months, custom, notes FROM vaccines WHERE profile_id = '{profileId}' LIMIT 0,300
```

**Node.js Implementation:**
```javascript
const query = `SELECT id, profile_id, name, done, done_date, due_date, age_months, custom, notes FROM vaccines WHERE profile_id = '${profileId}' LIMIT 0,300`;
const result = await zcql.executeZCQLQuery(query);
const vaccines = result.content || [];
```

---

### 2.2 Create Vaccine (Single)
**Supabase:**
```javascript
sb.from("vaccines").insert({
  id: uid(),
  profile_id: selId,
  user_id: session.user.id,
  name: newV.name.trim(),
  due_date: newV.dueDate,
  notes: newV.notes || null,
  done: false,
  custom: true,
  age_months: null,
  reminder_set: false
})
```

**ZCQL:**
```sql
INSERT INTO vaccines (id, profile_id, user_id, name, due_date, notes, done, custom, age_months, reminder_set) VALUES ('{vaccineId}', '{profileId}', '{userId}', '{name}', '{dueDate}', '{notes}', false, true, null, false)
```

**Node.js Implementation:**
```javascript
const query = `INSERT INTO vaccines (id, profile_id, user_id, name, due_date, notes, done, custom, age_months, reminder_set) VALUES ('${vaccineId}', '${profileId}', '${userId}', '${name}', '${dueDate}', '${notes}', false, true, null, false)`;
const result = await zcql.executeZCQLQuery(query);
```

---

### 2.3 Bulk Insert Vaccines (During Profile Creation)
**Supabase:**
```javascript
sb.from("vaccines").insert(vaxRows)
```

**ZCQL:**
Multiple INSERT statements (execute in sequence)

```sql
INSERT INTO vaccines (id, profile_id, user_id, name, due_date, done, custom, age_months, reminder_set, notes) VALUES ('{vaccineId1}', '{profileId}', '{userId}', '{name1}', '{dueDate1}', false, false, {ageMonths1}, false, '{notes1}')
INSERT INTO vaccines (id, profile_id, user_id, name, due_date, done, custom, age_months, reminder_set, notes) VALUES ('{vaccineId2}', '{profileId}', '{userId}', '{name2}', '{dueDate2}', false, false, {ageMonths2}, false, '{notes2}')
...
```

**Node.js Implementation:**
```javascript
for (const vaccine of vaccines) {
  const query = `INSERT INTO vaccines (id, profile_id, user_id, name, due_date, done, custom, age_months, reminder_set, notes) VALUES ('${vaccine.id}', '${vaccine.profileId}', '${vaccine.userId}', '${vaccine.name}', '${vaccine.dueDate}', false, ${vaccine.custom}, ${vaccine.ageMonths}, false, '${vaccine.notes}')`;
  await zcql.executeZCQLQuery(query);
}
```

---

### 2.4 Mark Vaccine as Done
**Supabase:**
```javascript
sb.from("vaccines").update({
  done: true,
  done_date: givenDate,
  notes: detailsJSON,
  photos: photosJSON
}).eq("id", vid)
```

**ZCQL:**
```sql
UPDATE vaccines SET done = true, done_date = '{doneDate}', notes = '{notes}' WHERE id = '{vaccineId}'
```

**Node.js Implementation:**
```javascript
const query = `UPDATE vaccines SET done = true, done_date = '${doneDate}', notes = '${notes}' WHERE id = '${vaccineId}'`;
const result = await zcql.executeZCQLQuery(query);
```

---

### 2.5 Undo Vaccine (Mark Not Done)
**Supabase:**
```javascript
sb.from("vaccines").update({
  done: false,
  done_date: null,
  photos: null,
  notes: null
}).eq("id", vid)
```

**ZCQL:**
```sql
UPDATE vaccines SET done = false, done_date = null, notes = null WHERE id = '{vaccineId}'
```

**Node.js Implementation:**
```javascript
const query = `UPDATE vaccines SET done = false, done_date = null, notes = null WHERE id = '${vaccineId}'`;
const result = await zcql.executeZCQLQuery(query);
```

---

### 2.6 Edit Vaccine Details
**Supabase:**
```javascript
sb.from("vaccines").update(updateData).eq("id", vid)
```

**ZCQL (Example):**
```sql
UPDATE vaccines SET name = '{name}', due_date = '{dueDate}', notes = '{notes}' WHERE id = '{vaccineId}'
```

**Node.js Implementation:**
```javascript
// Build dynamic SET clause based on what's being updated
const setClauses = [];
if (updateData.name) setClauses.push(`name = '${updateData.name}'`);
if (updateData.dueDate) setClauses.push(`due_date = '${updateData.dueDate}'`);
if (updateData.notes) setClauses.push(`notes = '${updateData.notes}'`);
if (updateData.done !== undefined) setClauses.push(`done = ${updateData.done}`);

const query = `UPDATE vaccines SET ${setClauses.join(', ')} WHERE id = '${vaccineId}'`;
const result = await zcql.executeZCQLQuery(query);
```

---

### 2.7 Delete Vaccine
**Supabase:**
```javascript
sb.from("vaccines").delete().eq("id", vid)
```

**ZCQL:**
```sql
DELETE FROM vaccines WHERE id = '{vaccineId}'
```

**Node.js Implementation:**
```javascript
const query = `DELETE FROM vaccines WHERE id = '${vaccineId}'`;
const result = await zcql.executeZCQLQuery(query);
```

---

## 3. MIGRATION QUERIES

### 3.1 Bulk Create Profiles and Vaccines (Migration)
**Use Case:** When user logs in with local data and needs to sync

**Node.js Implementation:**
```javascript
for (const profile of profiles) {
  // Insert profile
  const profileQuery = `INSERT INTO profiles (id, user_id, name, dob, avatar, photo_url, created_at) VALUES ('${profile.id}', '${userId}', '${profile.name}', '${profile.dob}', '${profile.avatar}', '${profile.photoUrl}', NOW())`;
  await zcql.executeZCQLQuery(profileQuery);

  // Insert vaccines for this profile
  for (const vaccine of profile.vaccines) {
    const vaccineQuery = `INSERT INTO vaccines (id, profile_id, user_id, name, due_date, done, done_date, custom, age_months, notes, reminder_set) VALUES ('${vaccine.id}', '${profile.id}', '${userId}', '${vaccine.name}', '${vaccine.dueDate}', ${vaccine.done}, '${vaccine.doneDate}', ${vaccine.custom}, ${vaccine.ageMonths}, '${vaccine.notes}', false)`;
    await zcql.executeZCQLQuery(vaccineQuery);
  }
}
```

---

## 4. COMMON PATTERNS

### String Escaping
Always escape single quotes in strings:
```javascript
const safeName = name.replace(/'/g, "''");  // Replace ' with ''
```

### NULL Handling
- To set to NULL: `null` (without quotes)
- To check for NULL: `WHERE column IS NULL`
- To check for NOT NULL: `WHERE column IS NOT NULL`

### Date Handling
- Format: 'YYYY-MM-DD' for DATE
- Format: 'YYYY-MM-DD HH:MM:SS' for DATETIME
- Use `NOW()` for current timestamp

### Response Handling
```javascript
const result = await zcql.executeZCQLQuery(query);
if (result.content) {
  const rows = result.content;  // Array of row objects
} else {
  // Handle error
}
```

---

## 5. IMPORTANT NOTES

1. **LIMIT:** Always include LIMIT clause for SELECT (max 300 rows per query)
2. **Transaction:** Execute bulk operations in sequence, not parallel
3. **Error Handling:** Wrap each query in try-catch
4. **String Escaping:** Always escape user input
5. **Performance:** Use specific column selection, not SELECT *
6. **Security:** Never directly interpolate user input - always validate/sanitize

---

## Next Steps

Update these serverless functions in Catalyst:
- [ ] loadProfiles
- [ ] loadVaccines
- [ ] createProfile
- [ ] updateProfile
- [ ] deleteProfile
- [ ] createVaccine (createCustomVaccine)
- [ ] updateVaccine (markVaccineDone, undoVaccine)
- [ ] deleteVaccine
- [ ] migrateLocalData
