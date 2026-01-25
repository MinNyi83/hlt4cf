# Deployment Guide

## 🚀 Deploy to Cloudflare

### Prerequisites
1. Cloudflare account
2. Wrangler CLI installed and logged in
3. Database created and schema applied

### Step 1: Login to Cloudflare
```bash
npx wrangler login
```

### Step 2: Apply Database Schema (Remote)
```bash
npm run db:remote
```

### Step 3: Set API Key Secret (Production)
```bash
# Generate a secure API key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Set it as a secret
wrangler secret put API_KEY
# When prompted, paste your generated API key
```

### Step 4: Deploy
```bash
# Deploy to production
npm run deploy

# Or deploy to a specific environment
npx wrangler deploy --env production
```

### Step 5: Update Frontend API Key
After deployment, update the frontend to use your production API key:

1. Open your deployed site
2. Open browser console (F12)
3. Run:
```javascript
localStorage.setItem('api_key', 'your-production-api-key-here');
location.reload();
```

## 🔧 Environment Configuration

### Development
- API Key: `dev-api-key-change-in-production` (default)
- Database: Local D1 database
- CORS: All origins allowed

### Production
- API Key: Set via `wrangler secret put API_KEY`
- Database: Remote D1 database
- CORS: Restricted to allowed origins

## 📝 Post-Deployment Checklist

- [ ] Database schema applied to remote
- [ ] API key secret set
- [ ] Application deployed successfully
- [ ] Frontend API key configured
- [ ] Test all endpoints
- [ ] Verify security headers
- [ ] Test rate limiting
- [ ] Monitor logs for errors

## 🧪 Testing After Deployment

### Test Health Check
```bash
curl https://your-worker.workers.dev/api
```

### Test API (Read)
```bash
curl https://your-worker.workers.dev/api/properties
```

### Test API (Write - requires API key)
```bash
curl -X POST https://your-worker.workers.dev/api/properties \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{"title":"Test","price":1000000,"ward":1,"location":"Test","type":"House","status":"For Sale","phone":"09123456789"}'
```

## 🔍 Monitoring

### View Logs
```bash
npx wrangler tail
```

### View Analytics
- Go to Cloudflare Dashboard
- Navigate to Workers & Pages
- Select your worker
- View analytics and logs

## 🐛 Troubleshooting

### Issue: API key not working
- Check if secret is set: `wrangler secret list`
- Verify frontend is sending `X-API-Key` header
- Check browser console for errors

### Issue: CORS errors
- Verify allowed origins in `src/index.ts`
- Check CORS headers in response
- Ensure credentials are included if needed

### Issue: Database errors
- Verify database ID in `wrangler.toml`
- Check if schema is applied: `npm run db:remote`
- View database in Cloudflare Dashboard

## 📚 Additional Resources

- [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- [Wrangler CLI Docs](https://developers.cloudflare.com/workers/wrangler/)
- [D1 Database Docs](https://developers.cloudflare.com/d1/)

