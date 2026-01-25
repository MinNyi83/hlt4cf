# Security Features

This document outlines the security features implemented in the Real Estate Listing Management application.

## 🔐 Security Features Implemented

### 1. **Rate Limiting**
- **GET requests**: 100 requests per minute per IP
- **Write operations** (POST, PUT, DELETE): 20 requests per minute per IP
- Prevents abuse and DDoS attacks
- Rate limit headers included in responses:
  - `X-RateLimit-Limit`: Maximum requests allowed
  - `X-RateLimit-Remaining`: Remaining requests
  - `X-RateLimit-Reset`: Reset time (Unix timestamp)

### 2. **API Key Authentication**
- Write operations (POST, PUT, DELETE) require API key
- Read operations (GET) are publicly accessible
- API key sent via `X-API-Key` header
- Default development key: `dev-api-key-change-in-production`
- **Production**: Set via `wrangler secret put API_KEY`

### 3. **Security Headers**
All responses include:
- `X-Content-Type-Options: nosniff` - Prevents MIME type sniffing
- `X-Frame-Options: DENY` - Prevents clickjacking
- `X-XSS-Protection: 1; mode=block` - XSS protection
- `Referrer-Policy: strict-origin-when-cross-origin` - Controls referrer information
- `Permissions-Policy` - Restricts browser features
- `Content-Security-Policy` - Prevents XSS and injection attacks

### 4. **CORS Configuration**
- Development: Allows all origins
- Production: Restricted to allowed origins
- Configurable allowed origins in `src/index.ts`
- Supports credentials for authenticated requests

### 5. **Request Size Limits**
- Maximum request size: 1MB
- Prevents large payload attacks
- Returns 413 status code if exceeded

### 6. **Input Validation**
- **Zod schemas** for all API inputs
- Type validation
- Range validation (prices, wards, etc.)
- Phone number format validation
- Email format validation (for agents)

### 7. **SQL Injection Prevention**
- All queries use **prepared statements** with parameter binding
- No string concatenation in SQL queries
- D1 database handles parameterization automatically

### 8. **XSS Prevention**
- HTML escaping in frontend (`escapeHtml` function)
- Content Security Policy headers
- Input sanitization utilities

### 9. **Activity Logging**
- All CRUD operations logged
- Tracks user actions, IP addresses, and changes
- Helps with audit trails and debugging

## 🔧 Configuration

### Setting API Key in Production

```bash
# Set API key secret
wrangler secret put API_KEY

# When prompted, enter your secure API key
```

### Frontend API Key

The frontend stores the API key in `localStorage`. To set it:

1. Open browser console
2. Run: `localStorage.setItem('api_key', 'your-api-key-here')`
3. Refresh the page

Or modify the default in `src/frontend.html`:

```javascript
let API_KEY = localStorage.getItem('api_key') || 'your-default-key';
```

## 🧪 Testing Security

### Test Rate Limiting
```bash
# Make 101 requests quickly
for i in {1..101}; do curl http://localhost:8787/api/properties; done
# Should return 429 after 100 requests
```

### Test API Key Authentication
```bash
# Without API key (should fail for POST)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'

# With API key (should succeed)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
```

### Test Request Size Limit
```bash
# Create a large payload (>1MB)
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-change-in-production" \
  -d '{"title":"'$(python -c "print('A'*1048577)")'",...}'
# Should return 413
```

## 📝 Security Best Practices

1. **Change default API key** in production
2. **Use HTTPS** in production (Cloudflare Workers provides this automatically)
3. **Regularly rotate API keys**
4. **Monitor activity logs** for suspicious activity
5. **Keep dependencies updated**
6. **Review and update CORS origins** as needed
7. **Set strong API keys** (use `generateApiKey()` function in `src/security.ts`)

## 🚨 Security Considerations

### Current Limitations

1. **In-memory rate limiting**: Not shared across Workers instances
   - **Solution**: Use Cloudflare KV or Durable Objects for distributed rate limiting

2. **Simple API key**: Single key for all users
   - **Solution**: Implement JWT or OAuth for user-based authentication

3. **No encryption at rest**: Database not encrypted
   - **Solution**: Use Cloudflare D1 encryption features

4. **No request signing**: API key sent in headers
   - **Solution**: Implement HMAC request signing

### Future Enhancements

- [ ] JWT-based authentication
- [ ] Role-based access control (RBAC)
- [ ] OAuth integration
- [ ] Distributed rate limiting with KV
- [ ] Request signing
- [ ] IP whitelisting
- [ ] Two-factor authentication
- [ ] Audit log export

## 📚 References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Cloudflare Workers Security](https://developers.cloudflare.com/workers/)
- [Hono Security](https://hono.dev/)

