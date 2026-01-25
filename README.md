# Real Estate Listing Management System

Cloudflare D1 Database နဲ့ Workers ကို အသုံးပြုထားတဲ့ Real Estate Listing Management System ဖြစ်ပါတယ်။

## Features

### 🏠 Property Management
- Property CRUD operations (Create, Read, Update, Delete)
- Advanced filtering (price, type, status, ward, search)
- Bulk import/export functionality
- Image management
- Internal remarks

### 👤 Agent Management
- Agent CRUD operations
- Commission tracking
- Agent-property relationships

### 📊 Dashboard Statistics
- Total properties count
- Active/Under Contract/Closed status
- For Sale/For Rent breakdown
- Total property value
- Agent count

## Technology Stack

- **Backend**: Cloudflare Workers
- **Database**: Cloudflare D1 (SQLite)
- **Framework**: Hono (lightweight web framework)
- **Language**: TypeScript

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Cloudflare account
- Wrangler CLI

### Installation

1. Install dependencies:

```bash
npm install
```

2. Create D1 database:

```bash
npm run db:create
```

This will output a database ID. Copy it and update `wrangler.toml`:

```toml
database_id = "your-database-id-here"
```

3. Initialize database schema (local):

```bash
npm run db:local
```

4. Run development server:

```bash
npm run dev
```

The API will be available at `http://localhost:8787`

### Deploy to Cloudflare

1. Login to Cloudflare:

```bash
npx wrangler login
```

2. Apply database schema to remote:

```bash
npm run db:remote
```

3. Deploy:

```bash
npm run deploy
```

## API Endpoints

### Properties

- `GET /api/properties` - Get all properties (with optional filters)
  - Query params: `minPrice`, `maxPrice`, `type`, `status`, `listingStatus`, `ward`, `search`
- `GET /api/properties/:id` - Get property by ID
- `POST /api/properties` - Create new property
- `PUT /api/properties/:id` - Update property
- `DELETE /api/properties/:id` - Delete property
- `POST /api/properties/bulk-import` - Bulk import properties
- `GET /api/properties/export` - Export all properties

### Agents

- `GET /api/agents` - Get all agents
- `GET /api/agents/:id` - Get agent by ID
- `POST /api/agents` - Create new agent
- `PUT /api/agents/:id` - Update agent
- `DELETE /api/agents/:id` - Delete agent

### Statistics

- `GET /api/stats` - Get dashboard statistics

## API Request/Response Examples

### Create Property

```bash
POST /api/properties
Content-Type: application/json

{
  "title": "Beautiful House in Downtown",
  "price": 500000000,
  "ward": 5,
  "location": "Downtown Yangon",
  "type": "House",
  "status": "For Sale",
  "listingStatus": "Active",
  "description": "A beautiful house with garden",
  "bedrooms": 3,
  "bathrooms": 2,
  "area": 2000,
  "phone": "09123456789",
  "commissionPercent": 3,
  "images": ["https://example.com/image1.jpg"],
  "internalRemarks": "Good location"
}
```

### Filter Properties

```bash
GET /api/properties?minPrice=100000000&maxPrice=1000000000&type=House&status=For%20Sale&ward=5
```

### Create Agent

```bash
POST /api/agents
Content-Type: application/json

{
  "name": "John Doe",
  "phone": "09123456789",
  "email": "john@example.com",
  "commissionPercent": 3
}
```

## Database Schema

### Properties Table

- `id` (TEXT, PRIMARY KEY)
- `title` (TEXT, NOT NULL)
- `price` (REAL, NOT NULL)
- `ward` (INTEGER, NOT NULL)
- `location` (TEXT, NOT NULL)
- `type` (TEXT: House, Apartment, Land, Shop)
- `status` (TEXT: For Sale, For Rent)
- `listing_status` (TEXT: Active, Under Contract, Closed)
- `description` (TEXT)
- `bedrooms` (INTEGER)
- `bathrooms` (INTEGER)
- `area` (REAL)
- `phone` (TEXT, NOT NULL)
- `commission_percent` (REAL)
- `agent_id` (TEXT, FOREIGN KEY)
- `images` (TEXT - JSON array)
- `internal_remarks` (TEXT)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

### Agents Table

- `id` (TEXT, PRIMARY KEY)
- `name` (TEXT, NOT NULL)
- `phone` (TEXT, NOT NULL)
- `email` (TEXT)
- `commission_percent` (REAL)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

## Frontend Integration

You can use this API with any frontend framework:

- Next.js
- React
- Vue
- Vanilla JavaScript
- Or any HTTP client

Example fetch call:

```javascript
// Get all properties
const response = await fetch('https://your-worker.workers.dev/api/properties');
const data = await response.json();

// Create property
const response = await fetch('https://your-worker.workers.dev/api/properties', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    title: 'New Property',
    price: 100000000,
    // ... other fields
  })
});
```

## Development

### Local Development

```bash
npm run dev
```

This starts a local development server with D1 database.

### Database Migrations

To modify the schema:

1. Update `schema.sql`
2. Run `npm run db:local` for local testing
3. Run `npm run db:remote` to apply to production

## Environment Variables

No environment variables needed for basic setup. Database binding is configured in `wrangler.toml`.

## Project Structure

```
.
├── src/
│   ├── index.ts      # Main Workers API
│   ├── db.ts         # Database operations
│   └── types.ts      # TypeScript types
├── schema.sql        # Database schema
├── wrangler.toml     # Cloudflare Workers config
├── package.json      # Dependencies
└── tsconfig.json     # TypeScript config
```

## License

MIT License

## Support

For issues or questions, please open an issue in the repository.

