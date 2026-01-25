# Setup Guide - Real Estate Listing System

## Step-by-Step Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Create Cloudflare D1 Database

```bash
npm run db:create
```

This command will output something like:
```
✅ Successfully created DB 'real-estate-db'!

[[d1_databases]]
binding = "DB"
database_name = "real-estate-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

### 3. Update wrangler.toml

Copy the `database_id` from the output above and update `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "real-estate-db"
database_id = "your-actual-database-id-here"
```

### 4. Initialize Database Schema (Local)

```bash
npm run db:local
```

This will create the tables in your local D1 database.

### 5. Start Development Server

```bash
npm run dev
```

The application will be available at `http://localhost:8787`

### 6. Deploy to Cloudflare (Production)

#### Login to Cloudflare

```bash
npx wrangler login
```

#### Apply Schema to Remote Database

```bash
npm run db:remote
```

#### Deploy

```bash
npm run deploy
```

After deployment, you'll get a URL like: `https://real-estate-listing.your-subdomain.workers.dev`

## Testing the API

### Using curl

```bash
# Get all properties
curl http://localhost:8787/api/properties

# Create a property
curl -X POST http://localhost:8787/api/properties \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Beautiful House",
    "price": 500000000,
    "ward": 5,
    "location": "Yangon",
    "type": "House",
    "status": "For Sale",
    "phone": "09123456789"
  }'

# Get statistics
curl http://localhost:8787/api/stats

# Create an agent
curl -X POST http://localhost:8787/api/agents \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "phone": "09123456789",
    "email": "john@example.com",
    "commissionPercent": 3
  }'
```

### Using the Web Interface

1. Open `http://localhost:8787` in your browser
2. Use the navigation buttons to switch between:
   - Dashboard: View statistics
   - Properties: Browse and filter properties
   - Agents: Manage agents
   - Add Property: Create new property listings

## Troubleshooting

### Database not found error

Make sure you've:
1. Created the database with `npm run db:create`
2. Updated `wrangler.toml` with the correct `database_id`
3. Run `npm run db:local` to initialize the schema

### CORS errors

CORS is already enabled in the code. If you still see errors, make sure the frontend is making requests to the correct origin.

### Type errors

Run `npm install` again to ensure all TypeScript types are installed correctly.

## Next Steps

- Customize the frontend HTML in `src/index.ts`
- Add authentication if needed
- Integrate with image storage (Cloudflare R2, etc.)
- Add more advanced filtering options
- Implement bulk import/export with Excel files

