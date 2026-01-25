# Security Testing Guide

## ✅ Security Features Tested

### 1. Rate Limiting Test
```bash
# Test GET rate limit (100 requests/minute)
for i in {1..101}; do 
  curl -s http://localhost:8787/api/properties > /dev/null
  echo "Request $i"
done
# Should return 429 after 100 requests

# Test POST rate limit (20 requests/minute)
for i in {1..21}; do 
  curl -X POST http://localhost:8787/api/properties \
    -H "Content-Type: application/json" \
    -H "X-API-Key: dev-api-key-change-in-production" \
    -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}' \
    -s > /dev/null
  echo "Request $i"
done
# Should return 429 after 20 requests
```

### 2. API Key Authentication Test
```bash
# Test without API key (should fail)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
# Expected: {"success":false,"error":"Unauthorized. API key required..."}

# Test with wrong API key (should fail)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: wrong-key" \
  -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
# Expected: {"success":false,"error":"Unauthorized. API key required..."}

# Test with correct API key (should succeed)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"Test Property","price":1000000,"ward":1,"location":"Test Location","type":"House","status":"For Sale","phone":"09123456789"}'
# Expected: {"success":true,"data":{...}}
```

### 3. Security Headers Test
```bash
curl -I http://localhost:8787/api/properties
# Check for:
# X-Content-Type-Options: nosniff
# X-Frame-Options: DENY
# X-XSS-Protection: 1; mode=block
# Referrer-Policy: strict-origin-when-cross-origin
# Content-Security-Policy: ...
```

### 4. Request Size Limit Test
```bash
# Create a large payload (>1MB)
python3 -c "import json; print(json.dumps({'title': 'A'*1048577, 'price': 1000000, 'ward': 1, 'location': 'Test', 'type': 'House', 'status': 'For Sale', 'phone': '09123456789'}))" | \
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d @-
# Expected: {"success":false,"error":"Request too large. Maximum size is 1024KB"}
```

### 5. Input Validation Test
```bash
# Test invalid phone number
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"123"}'
# Expected: Validation error

# Test invalid price (negative)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"Test","price":-1000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
# Expected: Validation error

# Test invalid ward (out of range)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"Test","price":1000000,"ward":200,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
# Expected: Validation error
```

### 6. SQL Injection Test
```bash
# Test SQL injection in search
curl "http://localhost:8787/api/properties?search=' OR '1'='1"
# Should not execute SQL, just treat as search string

# Test SQL injection in filters
curl "http://localhost:8787/api/properties?type=' OR '1'='1"
# Should not execute SQL, just treat as filter value
```

### 7. XSS Prevention Test
```bash
# Test XSS in title
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"<script>alert(\"XSS\")</script>","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
# Check frontend - script should be escaped and not executed
```

## 🧪 Manual Testing Checklist

### Frontend Tests
- [ ] Search functionality works with Enter key
- [ ] Property detail view displays correctly
- [ ] Edit property form works
- [ ] Delete property with confirmation works
- [ ] Add sample properties works
- [ ] Dark/light mode toggle works
- [ ] Mobile responsive design works
- [ ] Myanmar fonts display correctly
- [ ] Price displays in "M MMK" format

### API Tests
- [ ] GET /api/properties (no auth required)
- [ ] GET /api/properties/:id (no auth required)
- [ ] POST /api/properties (requires API key)
- [ ] PUT /api/properties/:id (requires API key)
- [ ] DELETE /api/properties/:id (requires API key)
- [ ] GET /api/stats (no auth required)
- [ ] GET /api/agents (no auth required)
- [ ] POST /api/agents (requires API key)
- [ ] GET /api/activity-logs (no auth required)
- [ ] GET /api/properties/export (no auth required)

### Security Tests
- [ ] Rate limiting works
- [ ] API key authentication works
- [ ] Security headers present
- [ ] CORS configured correctly
- [ ] Request size limit enforced
- [ ] Input validation works
- [ ] SQL injection prevented
- [ ] XSS prevented

## 📊 Test Results

Run all tests and document results here:

```
Date: ___________
Tester: ___________

Rate Limiting: [ ] PASS [ ] FAIL
API Key Auth: [ ] PASS [ ] FAIL
Security Headers: [ ] PASS [ ] FAIL
Request Size Limit: [ ] PASS [ ] FAIL
Input Validation: [ ] PASS [ ] FAIL
SQL Injection: [ ] PASS [ ] FAIL
XSS Prevention: [ ] PASS [ ] FAIL

Notes:
_______________________________________
_______________________________________
```

