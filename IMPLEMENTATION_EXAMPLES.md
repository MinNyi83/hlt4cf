# 🛠️ Implementation Examples

## 1. Pagination Implementation

### Database Function (src/db.ts)
```typescript
export async function getPropertiesPaginated(
  db: D1Database,
  filters?: PropertyFilters,
  page: number = 1,
  limit: number = 20
): Promise<{ data: Property[]; pagination: any }> {
  const offset = (page - 1) * limit;
  
  // Build query
  let query = 'SELECT * FROM properties WHERE 1=1';
  const params: any[] = [];
  
  // Add filters (same as before)
  if (filters?.minPrice) {
    query += ' AND price >= ?';
    params.push(filters.minPrice);
  }
  // ... other filters
  
  // Get total count
  const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as total');
  const countResult = await db.prepare(countQuery).bind(...params).first();
  const total = (countResult as any)?.total || 0;
  
  // Add pagination
  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);
  
  const result = await db.prepare(query).bind(...params).all();
  const properties = (result.results || []).map(rowToProperty);
  
  return {
    data: properties,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1
    }
  };
}
```

### API Endpoint (src/index.ts)
```typescript
app.get('/api/properties', async (c) => {
  try {
    const filters: PropertyFilters = {};
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    
    // ... filter logic
    
    const result = await getPropertiesPaginated(c.env.DB, filters, page, limit);
    return c.json({ success: true, ...result });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});
```

---

## 2. Image Upload with Cloudflare R2

### Setup wrangler.toml
```toml
[[r2_buckets]]
binding = "IMAGES"
bucket_name = "real-estate-images"
```

### Upload Endpoint
```typescript
app.post('/api/upload', async (c) => {
  try {
    const formData = await c.req.formData();
    const file = formData.get('image') as File;
    
    if (!file) {
      return c.json({ success: false, error: 'No file provided' }, 400);
    }
    
    // Generate unique filename
    const filename = `${crypto.randomUUID()}-${file.name}`;
    
    // Upload to R2
    await c.env.IMAGES.put(filename, file);
    
    // Get public URL
    const url = `https://your-r2-domain.com/${filename}`;
    
    return c.json({ success: true, url });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});
```

---

## 3. JWT Authentication

### Install dependency
```bash
npm install @hono/jwt
```

### Auth Middleware
```typescript
import { jwt } from '@hono/jwt';

const authMiddleware = jwt({
  secret: c.env.JWT_SECRET,
});

app.use('/api/*', authMiddleware);

// Login endpoint
app.post('/api/auth/login', async (c) => {
  const { email, password } = await c.req.json();
  
  // Verify credentials
  const user = await verifyUser(c.env.DB, email, password);
  
  if (!user) {
    return c.json({ success: false, error: 'Invalid credentials' }, 401);
  }
  
  // Generate token
  const token = await sign({ userId: user.id, role: user.role });
  
  return c.json({ success: true, token });
});
```

---

## 4. Excel Export

### Install dependency
```bash
npm install xlsx
```

### Export Endpoint
```typescript
import * as XLSX from 'xlsx';

app.get('/api/properties/export', async (c) => {
  try {
    const properties = await getProperties(c.env.DB);
    
    // Convert to Excel format
    const worksheet = XLSX.utils.json_to_sheet(
      properties.map(p => ({
        Title: p.title,
        Price: p.price,
        Location: p.location,
        Type: p.type,
        Status: p.status,
        Bedrooms: p.bedrooms,
        Bathrooms: p.bathrooms,
        Area: p.area,
        Phone: p.phone
      }))
    );
    
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Properties');
    
    const excelBuffer = XLSX.write(workbook, { type: 'buffer' });
    
    return new Response(excelBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename=properties.xlsx'
      }
    });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});
```

---

## 5. Enhanced Search with Full-Text

### Database Schema Update
```sql
-- Add full-text search index
CREATE VIRTUAL TABLE IF NOT EXISTS properties_fts USING fts5(
  title,
  location,
  description,
  content='properties',
  content_rowid='rowid'
);
```

### Search Function
```typescript
export async function searchProperties(
  db: D1Database,
  searchTerm: string
): Promise<Property[]> {
  const query = `
    SELECT p.* FROM properties p
    JOIN properties_fts fts ON p.rowid = fts.rowid
    WHERE properties_fts MATCH ?
    ORDER BY rank
  `;
  
  const result = await db.prepare(query).bind(searchTerm).all();
  return (result.results || []).map(rowToProperty);
}
```

---

## 6. Rate Limiting

### Using Cloudflare Rate Limiting
```typescript
import { rateLimiter } from 'hono-rate-limiter';

const limiter = rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 100, // Limit each IP to 100 requests per windowMs
});

app.use('/api/*', limiter);
```

---

## 7. Better Error Handling

### Error Handler Middleware
```typescript
app.onError((err, c) => {
  console.error(`${err}`);
  return c.json(
    {
      success: false,
      error: err.message || 'Internal Server Error',
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    },
    500
  );
});

app.notFound((c) => {
  return c.json({ success: false, error: 'Not Found' }, 404);
});
```

---

## 8. Input Validation with Zod

### Install dependency
```bash
npm install zod @hono/zod-validator
```

### Validation Schema
```typescript
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';

const propertySchema = z.object({
  title: z.string().min(3).max(200),
  price: z.number().positive(),
  ward: z.number().int().min(1).max(100),
  location: z.string().min(3),
  type: z.enum(['House', 'Apartment', 'Land', 'Shop']),
  status: z.enum(['For Sale', 'For Rent']),
  phone: z.string().regex(/^[0-9]{10,11}$/),
  bedrooms: z.number().int().min(0).optional(),
  bathrooms: z.number().int().min(0).optional(),
  area: z.number().positive().optional(),
});

app.post('/api/properties', zValidator('json', propertySchema), async (c) => {
  const data = c.req.valid('json');
  // ... create property
});
```

---

## 9. Activity Log

### Database Schema
```sql
CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  changes TEXT,
  ip_address TEXT,
  created_at INTEGER NOT NULL
);
```

### Logging Function
```typescript
export async function logActivity(
  db: D1Database,
  userId: string,
  action: string,
  entityType: string,
  entityId: string,
  changes?: any,
  ipAddress?: string
) {
  const id = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO activity_logs (id, user_id, action, entity_type, entity_id, changes, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    userId,
    action,
    entityType,
    entityId,
    changes ? JSON.stringify(changes) : null,
    ipAddress || null,
    Date.now()
  ).run();
}
```

---

## 10. Property Detail Page in Frontend

### Add to HTML
```html
<div id="property-detail" class="section hidden">
  <button onclick="showSection('properties')" class="mb-4">← Back</button>
  <div id="property-detail-content"></div>
</div>
```

### JavaScript Function
```javascript
async function viewProperty(id) {
  try {
    const res = await fetch(`${API_BASE}/api/properties/${id}`);
    const data = await res.json();
    
    if (data.success) {
      const prop = data.data;
      document.getElementById('property-detail-content').innerHTML = `
        <div class="bg-white p-6 rounded shadow">
          <h2 class="text-3xl font-bold mb-4">${prop.title}</h2>
          <p class="text-2xl text-blue-600 font-bold mb-4">${formatCurrency(prop.price)}</p>
          <p class="text-gray-600 mb-2">📍 ${prop.location}, Ward ${prop.ward}</p>
          <p class="mb-4">${prop.description}</p>
          <div class="grid grid-cols-3 gap-4 mb-4">
            <div><strong>Type:</strong> ${prop.type}</div>
            <div><strong>Status:</strong> ${prop.status}</div>
            <div><strong>Listing:</strong> ${prop.listingStatus}</div>
            <div><strong>Bedrooms:</strong> ${prop.bedrooms}</div>
            <div><strong>Bathrooms:</strong> ${prop.bathrooms}</div>
            <div><strong>Area:</strong> ${prop.area} sq ft</div>
          </div>
          <p><strong>Contact:</strong> ${prop.phone}</p>
          <button onclick="editProperty('${prop.id}')" class="mt-4 bg-blue-500 text-white px-4 py-2 rounded">Edit</button>
        </div>
      `;
      showSection('property-detail');
    }
  } catch (e) {
    alert('Error loading property: ' + e.message);
  }
}
```

---

These are practical examples you can implement. Start with the ones that provide the most value for your use case! 🚀

