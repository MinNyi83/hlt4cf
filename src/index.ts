import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { zValidator } from '@hono/zod-validator';
import { Env } from './db';
import {
  getProperties,
  getPropertiesPaginated,
  getPropertyById,
  createProperty,
  updateProperty,
  deleteProperty,
  getAgents,
  getAgentById,
  createAgent,
  updateAgent,
  deleteAgent,
  logActivity,
  getActivityLogs,
  createUser,
  getUserByEmail,
  getUserById,
  getUsers,
  updateUserRole,
} from './db';
import { getStats } from './db';
import { PropertyFilters, BulkImportResult } from './types';
import { propertySchema, agentSchema, updatePropertySchema, updateAgentSchema, registerSchema, loginSchema } from './validation';
import { suggestionSchema } from './validation';
import { getClientIP } from './utils';
import { rateLimit, requireApiKey, securityHeaders, requestSizeLimit, signJwt, verifyJwt, hashPassword, verifyPassword } from './security';
import html from './frontend.html';
import { addDemoUser } from './add-demo-user';
import * as XLSX from 'xlsx';

const app = new Hono<{ Bindings: Env }>();

// Security: Add security headers to all responses
app.use('/*', securityHeaders());

// Security: Rate limiting - 100 requests per minute for GET, 20 for write operations
app.use('/api/*', async (c, next) => {
  // Skip rate limiting for login endpoint
  if (c.req.path === '/api/auth/login') {
    return next();
  }
  const isWriteOperation = ['POST', 'PUT', 'DELETE'].includes(c.req.method);
  const limit = isWriteOperation ? 20 : 100;
  return rateLimit(limit, 60000)(c, next);
});

// Security: Request size limit (1MB)
app.use('/api/*', requestSizeLimit(1024 * 1024));

// Security: CORS - restrict to specific origins in production
const allowedOrigins = [
  'http://localhost:8787',
  'http://localhost:3000',
  'https://real-estate-listing.*.workers.dev',
  // Add your production domain here
];

app.use('/*', cors({
  origin: (origin) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return '*';
    
    // In development (localhost), allow all origins
    // In production, check against allowed origins
    const isProduction = origin.includes('workers.dev') || origin.includes('cloudflare');
    
    if (!isProduction) {
      // Development - allow all
      return origin;
    }
    
    // In production, check against allowed origins
    const isAllowed = allowedOrigins.some(allowed => {
      if (allowed.includes('*')) {
        const pattern = new RegExp('^' + allowed.replace(/\*/g, '.*') + '$');
        return pattern.test(origin);
      }
      return origin === allowed;
    });
    
    return isAllowed ? origin : allowedOrigins[0];
  },
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'X-API-Key', 'Authorization'],
  credentials: true,
}));

// Security: API Key authentication for write operations
// Get API key from environment variable (set in wrangler.toml secrets) or use default for development
// In production, set via: wrangler secret put API_KEY
const getApiKey = (env: any) => {
  // In Cloudflare Workers, use env.API_KEY or fallback to default
  return env?.API_KEY || 'dev-api-key-change-in-production';
};

// Apply API key middleware to write operations
app.use('/api/properties', async (c, next) => {
  const apiKey = getApiKey(c.env);
  return requireApiKey(apiKey)(c, next);
});

app.use('/api/agents', async (c, next) => {
  const apiKey = getApiKey(c.env);
  return requireApiKey(apiKey)(c, next);
});

// Suggestions endpoint: allow unauthenticated submissions; stored via activity_logs
app.post('/api/suggestions', zValidator('json', suggestionSchema), async (c) => {
  try {
    const body = c.req.valid('json');
    const ipAddress = getClientIP(c.req.raw);
    const id = crypto.randomUUID();

    // Store suggestion as an activity log entry
    await logActivity(c.env.DB, undefined, 'submitted', 'suggestion', id, { name: body.name, email: body.email, message: body.message }, ipAddress);

    return c.json({ success: true, data: { id } }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Authentication ====================

const getJwtSecret = (env: any) => env?.JWT_SECRET || env?.API_KEY || 'dev-jwt-secret-change-in-production';

// Register
app.post('/api/auth/register', zValidator('json', registerSchema), async (c) => {
  try {
    const body = c.req.valid('json');
    const existing = await getUserByEmail(c.env.DB, body.email);
    if (existing) return c.json({ success: false, error: 'Email already registered' }, 400);

    const passwordHash = await hashPassword(body.password);
    const user = await createUser(c.env.DB, { name: body.name, email: body.email, passwordHash, role: 'user' });

    const token = await signJwt({ id: user.id, email: user.email, role: user.role, name: user.name }, getJwtSecret(c.env), 60 * 60 * 24);

    return c.json({ success: true, data: { user: { id: user.id, name: user.name, email: user.email, role: user.role }, token } }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Login
app.post('/api/auth/login', zValidator('json', loginSchema), async (c) => {
  try {
    const body = c.req.valid('json');
    const user = await getUserByEmail(c.env.DB, body.email);
    if (!user) return c.json({ success: false, error: 'Invalid credentials' }, 401);

    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) return c.json({ success: false, error: 'Invalid credentials' }, 401);

    const token = await signJwt({ id: user.id, email: user.email, role: user.role, name: user.name }, getJwtSecret(c.env), 60 * 60 * 24);

    return c.json({ success: true, data: { user: { id: user.id, name: user.name, email: user.email, role: user.role }, token } });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Me - get current user
app.get('/api/auth/me', async (c) => {
  try {
    const auth = c.req.header('Authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.split(' ')[1] : undefined;
    if (!token) return c.json({ success: false, error: 'Missing token' }, 401);
    const payload = await verifyJwt(token, getJwtSecret(c.env));
    if (!payload) return c.json({ success: false, error: 'Invalid or expired token' }, 401);
    const user = await getUserById(c.env.DB, payload.id);
    if (!user) return c.json({ success: false, error: 'User not found' }, 404);
    return c.json({ success: true, data: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Users (admin) ====================

// List users (admin only)
app.get('/api/users', async (c) => {
  try {
    const auth = c.req.header('Authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.split(' ')[1] : undefined;
    if (!token) return c.json({ success: false, error: 'Missing token' }, 401);
    const payload = await verifyJwt(token, getJwtSecret(c.env));
    if (!payload) return c.json({ success: false, error: 'Invalid or expired token' }, 401);
    if (payload.role !== 'admin') return c.json({ success: false, error: 'Forbidden' }, 403);

    const users = await getUsers(c.env.DB);
    const safe = users.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt, updatedAt: u.updatedAt }));
    return c.json({ success: true, data: safe });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Update user role (admin only)
app.put('/api/users/:id/role', async (c) => {
  try {
    const auth = c.req.header('Authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.split(' ')[1] : undefined;
    if (!token) return c.json({ success: false, error: 'Missing token' }, 401);
    const payload = await verifyJwt(token, getJwtSecret(c.env));
    if (!payload) return c.json({ success: false, error: 'Invalid or expired token' }, 401);
    if (payload.role !== 'admin') return c.json({ success: false, error: 'Forbidden' }, 403);

    const id = c.req.param('id');
    const body = await c.req.json();
    const role = body.role;
    if (!role) return c.json({ success: false, error: 'Missing role' }, 400);

    const user = await updateUserRole(c.env.DB, id, role);
    if (!user) return c.json({ success: false, error: 'User not found' }, 404);

    // Log activity
    const ipAddress = getClientIP(c.req.raw);
    await logActivity(c.env.DB, payload.id, 'updated', 'user', user.id, { role: user.role }, ipAddress);

    return c.json({ success: true, data: { id: user.id, role: user.role } });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Serve the static HTML frontend from the imported file
app.get('/', async (c) => {
  return c.html(html);
});

// Keep the /old route for now, but have it also serve the new HTML
app.get('/old', async (c) => {
  return c.html(html);
});

// Health check API
app.get('/api', (c) => {
  return c.json({ message: 'Real Estate Listing API', version: '1.0.0' });
});

// ==================== Properties Routes ====================

// Get all properties with optional filters and pagination
app.get('/api/properties', async (c) => {
  try {
    const filters: PropertyFilters = {};
    
    const minPrice = c.req.query('minPrice');
    const maxPrice = c.req.query('maxPrice');
    const type = c.req.query('type');
    const status = c.req.query('status');
    const listingStatus = c.req.query('listingStatus');
    const ward = c.req.query('ward');
    const search = c.req.query('search');
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    const usePagination = c.req.query('paginate') === 'true' || c.req.query('page');

    if (minPrice) filters.minPrice = parseFloat(minPrice);
    if (maxPrice) filters.maxPrice = parseFloat(maxPrice);
    if (type) filters.type = type as any;
    if (status) filters.status = status as any;
    if (listingStatus) filters.listingStatus = listingStatus as any;
    if (ward) filters.ward = parseInt(ward);
    if (search) filters.search = search;

    if (usePagination) {
      const result = await getPropertiesPaginated(c.env.DB, filters, page, limit);
      return c.json({ success: true, ...result });
    } else {
      const properties = await getProperties(c.env.DB, filters);
      return c.json({ success: true, data: properties });
    }
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Export all properties to Excel (must be before /:id route)
app.get('/api/properties/export', async (c) => {
  try {
    const properties = await getProperties(c.env.DB);
    
    // Convert to Excel format
    const worksheet = XLSX.utils.json_to_sheet(
      properties.map(p => ({
        'Title': p.title,
        'Price (MMK)': p.price,
        'Ward': p.ward,
        'Location': p.location,
        'Type': p.type,
        'Status': p.status,
        'Listing Status': p.listingStatus,
        'Bedrooms': p.bedrooms,
        'Bathrooms': p.bathrooms,
        'Area (sq ft)': p.area,
        'Phone': p.phone,
        'Commission %': p.commissionPercent,
        'Description': p.description,
        'Created At': p.createdAt.toISOString(),
      }))
    );
    
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Properties');
    
    // Generate Excel file buffer
    const excelBuffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    
    return new Response(excelBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename=properties.xlsx',
      },
    });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Get chart data for dashboard
app.get('/api/properties/chart-data', async (c) => {
  try {
    const properties = await getProperties(c.env.DB);
    
    // Group by type with proper typing
    const typeData: Record<string, number> = properties.reduce((acc, prop) => {
      acc[prop.type] = (acc[prop.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Group by status with proper typing
    const statusData: Record<string, number> = properties.reduce((acc, prop) => {
      acc[prop.status] = (acc[prop.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return c.json({
      success: true,
      data: {
        typeData,
        statusData
      }
    });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Get property by ID
app.get('/api/properties/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const property = await getPropertyById(c.env.DB, id);
    
    if (!property) {
      return c.json({ success: false, error: 'Property not found' }, 404);
    }
    
    return c.json({ success: true, data: property });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Create new property with validation
app.post('/api/properties', zValidator('json', propertySchema), async (c) => {
  try {
    const body = c.req.valid('json');
    const ipAddress = getClientIP(c.req.raw);

    const property = await createProperty(c.env.DB, {
      title: body.title,
      price: body.price,
      ward: body.ward,
      location: body.location,
      type: body.type,
      status: body.status,
      listingStatus: body.listingStatus || 'Active',
      description: body.description || '',
      bedrooms: body.bedrooms || 0,
      bathrooms: body.bathrooms || 0,
      area: body.area || 0,
      phone: body.phone,
      commissionPercent: body.commissionPercent || 0,
      agentId: body.agentId || undefined,
      images: body.images || [],
      internalRemarks: body.internalRemarks || undefined,
    });

    // Log activity
    await logActivity(c.env.DB, undefined, 'created', 'property', property.id, property, ipAddress);

    return c.json({ success: true, data: property }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Update property with validation
app.put('/api/properties/:id', zValidator('json', updatePropertySchema), async (c) => {
  try {
    const id = c.req.param('id');
    const body = c.req.valid('json');
    const ipAddress = getClientIP(c.req.raw);

    const oldProperty = await getPropertyById(c.env.DB, id);
    if (!oldProperty) {
      return c.json({ success: false, error: 'Property not found' }, 404);
    }

    const property = await updateProperty(c.env.DB, id, body);
    
    if (!property) {
      return c.json({ success: false, error: 'Property not found' }, 404);
    }

    // Log activity
    await logActivity(c.env.DB, undefined, 'updated', 'property', id, { old: oldProperty, new: property }, ipAddress);

    return c.json({ success: true, data: property });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Delete property
app.delete('/api/properties/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const ipAddress = getClientIP(c.req.raw);
    
    const property = await getPropertyById(c.env.DB, id);
    if (!property) {
      return c.json({ success: false, error: 'Property not found' }, 404);
    }

    const success = await deleteProperty(c.env.DB, id);
    
    if (!success) {
      return c.json({ success: false, error: 'Failed to delete property' }, 500);
    }

    // Log activity
    await logActivity(c.env.DB, undefined, 'deleted', 'property', id, property, ipAddress);

    return c.json({ success: true, message: 'Property deleted' });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Agents Routes ====================

// Get all agents
app.get('/api/agents', async (c) => {
  try {
    const agents = await getAgents(c.env.DB);
    return c.json({ success: true, data: agents });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Get agent by ID
app.get('/api/agents/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const agent = await getAgentById(c.env.DB, id);
    
    if (!agent) {
      return c.json({ success: false, error: 'Agent not found' }, 404);
    }
    
    return c.json({ success: true, data: agent });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Create new agent with validation
app.post('/api/agents', zValidator('json', agentSchema), async (c) => {
  try {
    const body = c.req.valid('json');
    const ipAddress = getClientIP(c.req.raw);

    const agent = await createAgent(c.env.DB, {
      name: body.name,
      phone: body.phone,
      email: body.email || undefined,
      commissionPercent: body.commissionPercent || 0,
    });

    // Log activity
    await logActivity(c.env.DB, undefined, 'created', 'agent', agent.id, agent, ipAddress);

    return c.json({ success: true, data: agent }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Update agent with validation
app.put('/api/agents/:id', zValidator('json', updateAgentSchema), async (c) => {
  try {
    const id = c.req.param('id');
    const body = c.req.valid('json');
    const ipAddress = getClientIP(c.req.raw);

    const oldAgent = await getAgentById(c.env.DB, id);
    if (!oldAgent) {
      return c.json({ success: false, error: 'Agent not found' }, 404);
    }

    const agent = await updateAgent(c.env.DB, id, body);
    
    if (!agent) {
      return c.json({ success: false, error: 'Agent not found' }, 404);
    }

    // Log activity
    await logActivity(c.env.DB, undefined, 'updated', 'agent', id, { old: oldAgent, new: agent }, ipAddress);

    return c.json({ success: true, data: agent });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// Delete agent
app.delete('/api/agents/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const ipAddress = getClientIP(c.req.raw);
    
    const agent = await getAgentById(c.env.DB, id);
    if (!agent) {
      return c.json({ success: false, error: 'Agent not found' }, 404);
    }

    const success = await deleteAgent(c.env.DB, id);
    
    if (!success) {
      return c.json({ success: false, error: 'Failed to delete agent' }, 500);
    }

    // Log activity
    await logActivity(c.env.DB, undefined, 'deleted', 'agent', id, agent, ipAddress);

    return c.json({ success: true, message: 'Agent deleted' });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Bulk Operations ====================

// Bulk import properties
app.post('/api/properties/bulk-import', async (c) => {
  try {
    const body = await c.req.json();
    const properties = body.properties || [];
    
    const result: BulkImportResult = {
      success: 0,
      failed: 0,
      errors: [],
    };

    for (let i = 0; i < properties.length; i++) {
      const prop = properties[i];
      try {
        if (!prop.title || !prop.price || !prop.location || !prop.type || !prop.status) {
          result.failed++;
          result.errors.push({
            row: i + 1,
            message: 'Missing required fields',
          });
          continue;
        }

        await createProperty(c.env.DB, {
          title: prop.title,
          price: parseFloat(prop.price),
          ward: parseInt(prop.ward) || 1,
          location: prop.location,
          type: prop.type,
          status: prop.status,
          listingStatus: prop.listingStatus || 'Active',
          description: prop.description || '',
          bedrooms: parseInt(prop.bedrooms) || 0,
          bathrooms: parseInt(prop.bathrooms) || 0,
          area: parseFloat(prop.area) || 0,
          phone: prop.phone || '',
          commissionPercent: parseFloat(prop.commissionPercent) || 0,
          agentId: prop.agentId || undefined,
          images: Array.isArray(prop.images) ? prop.images : [],
          internalRemarks: prop.internalRemarks || undefined,
        });

        result.success++;
      } catch (error: any) {
        result.failed++;
        result.errors.push({
          row: i + 1,
          message: error.message,
        });
      }
    }

    return c.json({ success: true, data: result });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Statistics ====================

// Get dashboard statistics
app.get('/api/stats', async (c) => {
  try {
    const stats = await getStats(c.env.DB);
    return c.json({ success: true, data: stats });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== API Routes ====================

// Add demo admin user
app.post('/api/setup-demo', async (c) => {
  try {
    const result = await addDemoUser(c.env.DB);
    return c.json(result);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Static Files ====================

// Serve CSS file
app.get('/frontend.css', async (c) => {
  try {
    const cssContent = `
/* Real Estate App Styles */
.loading { opacity: 0.6; pointer-events: none; }

.toast {
  position: fixed;
  top: 20px;
  right: 20px;
  padding: 16px 24px;
  border-radius: 8px;
  color: white;
  z-index: 1000;
  animation: slideIn 0.3s ease;
  max-width: 90%;
}

@keyframes slideIn {
  from { transform: translateX(400px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

.toast.success { background: #10b981; }
.toast.error { background: #ef4444; }
.toast.info { background: #3b82f6; }

@media (max-width: 768px) {
  .toast {
    right: 10px;
    left: 10px;
    max-width: calc(100% - 20px);
  }
}`;
    c.header('Content-Type', 'text/css');
    return c.body(cssContent);
  } catch (error) {
    return c.text('/* CSS not found */', 404, { 'Content-Type': 'text/css' });
  }
});

// Serve JS file
app.get('/frontend.js', async (c) => {
  try {
    // Inline JS content (simplified version)
    const jsContent = `
// Real Estate App JavaScript
const API_BASE = window.location.origin;

// API Key for write operations (stored in localStorage, set via environment or user input)
let API_KEY = localStorage.getItem('api_key') || 'dev-api-key-change-in-production';
let currentPage = 1;
let typeChart, statusChart;
let isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
let currentUser = null;
try {
  currentUser = JSON.parse(localStorage.getItem('currentUser') || 'null');
} catch (e) {
  currentUser = null;
  localStorage.removeItem('currentUser');
  localStorage.removeItem('isLoggedIn');
  localStorage.removeItem('auth_token');
}

// Helper function to get headers with API key or auth token for write operations
function getHeaders(includeApiKey = false) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('auth_token');
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (includeApiKey) {
    headers['X-API-Key'] = API_KEY;
  }
  return headers;
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  
  toast.textContent = message;
  toast.className = \`toast \${type}\`;
  toast.classList.remove('hidden');
  
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

function showSection(section) {
  try {
    console.log('Switching to section:', section);
    
    // Hide all sections with both class and style
    document.querySelectorAll('.section').forEach(s => {
      s.classList.add('hidden');
      s.style.display = 'none';
    });
    
    // Show selected section
    const el = document.getElementById(section);
    if (el) {
      el.classList.remove('hidden');
      el.style.display = 'block';
      console.log('Section displayed:', section);
      
      // Load section-specific data
      if (section === 'dashboard') {
        loadStats();
        loadCharts();
      } else if (section === 'properties') {
        loadProperties(1);
      } else if (section === 'agents') {
        loadAgents();
      } else if (section === 'users') {
        loadUsers();
      } else if (section === 'activity-logs') {
        loadActivityLogs();
      }
    } else {
      console.error('Section not found:', section);
      showToast('Section not found: ' + section, 'error');
    }
  } catch (e) {
    console.error('Error showing section:', e);
    showToast('Error: ' + e.message, 'error');
  }
}

// Auth Functions
function showLoginForm() {
  const modal = document.getElementById('login-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }
}

function closeLoginForm() {
  const modal = document.getElementById('login-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  try {
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    const res = await fetch(API_BASE + '/api/auth/login', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ email, password })
    });
    
    const data = await res.json();
    console.log('Login response:', data);
    if (data.success) {
      localStorage.setItem('auth_token', data.data.token);
      localStorage.setItem('currentUser', JSON.stringify(data.data.user));
      localStorage.setItem('isLoggedIn', 'true');
      currentUser = data.data.user;
      console.log('Set currentUser:', currentUser);
      isLoggedIn = true;
      
      updateAuthUI();
      closeLoginForm();
      showToast('Login successful!', 'success');
      loadStats();
    } else {
      showToast('Login failed: ' + (data.error || 'Invalid credentials'), 'error');
    }
  } catch (e) {
    showToast('Login error: ' + e.message, 'error');
  }
}

function logout() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('currentUser');
  localStorage.removeItem('isLoggedIn');
  isLoggedIn = false;
  currentUser = null;
  updateAuthUI();
  showToast('Logged out successfully', 'info');
  showSection('dashboard');
}

function updateAuthUI() {
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const usersNavBtn = document.getElementById('users-nav-btn');
  
  console.log('updateAuthUI called:', { isLoggedIn, currentUser });
  
  if (isLoggedIn) {
    if (loginBtn) loginBtn.classList.add('hidden');
    if (logoutBtn) logoutBtn.classList.remove('hidden');
    // Show Users button only for admin users
    if (usersNavBtn) {
      if (currentUser && currentUser.role === 'admin') {
        console.log('Showing Users button for admin:', currentUser);
        usersNavBtn.classList.remove('hidden');
      } else {
        console.log('Hiding Users button, not admin:', currentUser);
        usersNavBtn.classList.add('hidden');
      }
    }
  } else {
    if (loginBtn) loginBtn.classList.remove('hidden');
    if (logoutBtn) logoutBtn.classList.add('hidden');
    if (usersNavBtn) usersNavBtn.classList.add('hidden');
  }
}

// Dark Mode
let isDarkMode = localStorage.getItem('darkMode') === 'true';

function initDarkMode() {
  if (isDarkMode) {
    document.documentElement.classList.add('dark');
    const icon = document.getElementById('dark-mode-icon');
    const btn = document.getElementById('dark-mode-btn');
    if (icon) icon.textContent = '☀️';
    if (btn) btn.innerHTML = '<span id="dark-mode-icon">☀️</span> Light Mode';
  }
}

function toggleDarkMode() {
  isDarkMode = !isDarkMode;
  localStorage.setItem('darkMode', isDarkMode.toString());
  
  if (isDarkMode) {
    document.documentElement.classList.add('dark');
    const icon = document.getElementById('dark-mode-icon');
    const btn = document.getElementById('dark-mode-btn');
    if (icon) icon.textContent = '☀️';
    if (btn) btn.innerHTML = '<span id="dark-mode-icon">☀️</span> Light Mode';
  } else {
    document.documentElement.classList.remove('dark');
    const icon = document.getElementById('dark-mode-icon');
    const btn = document.getElementById('dark-mode-btn');
    if (icon) icon.textContent = '🌙';
    if (btn) btn.innerHTML = '<span id="dark-mode-icon">🌙</span> Dark Mode';
  }
}

// Dashboard Functions
async function loadStats() {
  try {
    const res = await fetch(API_BASE + '/api/stats');
    if (!res.ok) {
      throw new Error('Failed to load stats: ' + res.status);
    }
    const data = await res.json();
    if (data.success) {
      const totalEl = document.getElementById('stat-total');
      const activeEl = document.getElementById('stat-active');
      const agentsEl = document.getElementById('stat-agents');
      const valueEl = document.getElementById('stat-value');
      
      if (totalEl) totalEl.textContent = data.data.totalProperties || 0;
      if (activeEl) activeEl.textContent = data.data.activeProperties || 0;
      if (agentsEl) agentsEl.textContent = data.data.totalAgents || 0;
      if (valueEl) valueEl.textContent = formatCurrencyM(data.data.totalValue || 0);
    } else {
      throw new Error(data.error || 'Failed to load stats');
    }
  } catch (e) {
    console.error('Error loading stats:', e);
    showToast('Error loading stats: ' + e.message, 'error');
    // Set default values on error
    const totalEl = document.getElementById('stat-total');
    const activeEl = document.getElementById('stat-active');
    const agentsEl = document.getElementById('stat-agents');
    const valueEl = document.getElementById('stat-value');
    if (totalEl) totalEl.textContent = '0';
    if (activeEl) activeEl.textContent = '0';
    if (agentsEl) agentsEl.textContent = '0';
    if (valueEl) valueEl.textContent = '0 M MMK';
  }
}

function loadCharts() {
  try {
    // Destroy existing charts if they exist
    if (typeChart) {
      typeChart.destroy();
    }
    if (statusChart) {
      statusChart.destroy();
    }

    // Create type chart
    const typeCtx = document.getElementById('typeChart');
    if (typeCtx) {
      typeCtx.style.height = window.innerWidth < 768 ? '150px' : '200px';
      typeCtx.style.width = '100%';
      typeCtx.style.maxHeight = window.innerWidth < 768 ? '150px' : '200px';
      typeChart = new Chart(typeCtx, {
        type: 'doughnut',
        data: {
          labels: ['House', 'Apartment', 'Land', 'Shop'],
          datasets: [{
            data: [0, 0, 0, 0],
            backgroundColor: [
              '#3B82F6',
              '#10B981',
              '#F59E0B',
              '#EF4444'
            ],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          aspectRatio: window.innerWidth < 768 ? 1 : 1,
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                padding: window.innerWidth < 768 ? 5 : 10,
                font: {
                  size: window.innerWidth < 768 ? 9 : 11
                }
              }
            }
          },
          layout: {
            padding: {
              top: window.innerWidth < 768 ? 5 : 10,
              bottom: window.innerWidth < 768 ? 5 : 10
            }
          }
        }
      });
    }

    // Create status chart
    const statusCtx = document.getElementById('statusChart');
    if (statusCtx) {
      statusCtx.style.height = window.innerWidth < 768 ? '150px' : '200px';
      statusCtx.style.width = '100%';
      statusCtx.style.maxHeight = window.innerWidth < 768 ? '150px' : '200px';
      statusChart = new Chart(statusCtx, {
        type: 'bar',
        data: {
          labels: ['For Sale', 'For Rent', 'Sold', 'Under Contract'],
          datasets: [{
            label: 'Properties',
            data: [0, 0, 0, 0],
            backgroundColor: [
              '#10B981',
              '#3B82F6',
              '#F59E0B',
              '#EF4444'
            ],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          aspectRatio: window.innerWidth < 768 ? 1.5 : 2,
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                stepSize: 1,
                font: {
                  size: window.innerWidth < 768 ? 8 : 10
                }
              }
            },
            x: {
              ticks: {
                font: {
                  size: window.innerWidth < 768 ? 8 : 10
                }
              }
            }
          },
          plugins: {
            legend: {
              display: false
            }
          },
          layout: {
            padding: {
              top: window.innerWidth < 768 ? 5 : 10,
              bottom: window.innerWidth < 768 ? 5 : 10
            }
          }
        }
      });
    }

    // Load chart data
    loadChartData();
  } catch (e) {
    console.error('Error loading charts:', e);
  }
}

async function loadChartData() {
  try {
    const res = await fetch(API_BASE + '/api/properties/chart-data');
    const data = await res.json();
    
    if (data.success) {
      // Update type chart
      if (typeChart && data.data.typeData) {
        typeChart.data.datasets[0].data = [
          data.data.typeData.House || 0,
          data.data.typeData.Apartment || 0,
          data.data.typeData.Land || 0,
          data.data.typeData.Shop || 0
        ];
        typeChart.update();
      }

      // Update status chart
      if (statusChart && data.data.statusData) {
        statusChart.data.datasets[0].data = [
          data.data.statusData['For Sale'] || 0,
          data.data.statusData['For Rent'] || 0,
          data.data.statusData.Sold || 0,
          data.data.statusData['Under Contract'] || 0
        ];
        statusChart.update();
      }
    }
  } catch (e) {
    console.error('Error loading chart data:', e);
  }
}

// Property Functions
function showAddProperty() {
  try {
    console.log('Showing add property form');
    const form = document.getElementById('property-form');
    if (form) {
      form.reset();
      showSection('add-property');
      showToast('Add property form opened', 'info');
    } else {
      console.error('Property form not found');
      showToast('Property form not found', 'error');
    }
  } catch (e) {
    console.error('Error showing add property form:', e);
    showToast('Error: ' + e.message, 'error');
  }
}

async function loadProperties(page = 1) {
  try {
    const loading = document.getElementById('loading');
    const propertiesList = document.getElementById('properties-list');
    
    loading.classList.remove('hidden');
    propertiesList.innerHTML = '';

    // Get filter values
    const filters = {};
    const search = document.getElementById('search')?.value;
    const minPrice = document.getElementById('min-price')?.value;
    const maxPrice = document.getElementById('max-price')?.value;
    const type = document.getElementById('filter-type')?.value;
    const status = document.getElementById('filter-status')?.value;
    const listingStatus = document.getElementById('filter-listing-status')?.value;
    const ward = document.getElementById('filter-ward')?.value;

    if (search) filters.search = search;
    if (minPrice) filters.minPrice = parseFloat(minPrice) * 1000000;
    if (maxPrice) filters.maxPrice = parseFloat(maxPrice) * 1000000;
    if (type) filters.type = type;
    if (status) filters.status = status;
    if (listingStatus) filters.listingStatus = listingStatus;
    if (ward) filters.ward = parseInt(ward);

    const params = new URLSearchParams({
      page: page,
      limit: 12,
      ...filters
    });

    const res = await fetch(API_BASE + '/api/properties?' + params.toString());
    const data = await res.json();
    
    loading.classList.add('hidden');
    
    if (data.success) {
      const properties = data.data || [];
      if (properties.length === 0) {
        propertiesList.innerHTML = '<p class="text-center text-gray-500 py-8">No properties found</p>';
        return;
      }

      let html = properties.map(prop => \`
        <div class="bg-white dark:bg-gray-800 p-4 rounded-lg shadow hover:shadow-lg transition-shadow">
          <div class="mb-3">
            <h3 class="font-bold text-lg mb-1">\${escapeHtml(prop.title)}</h3>
            <p class="text-blue-600 font-bold text-xl">\${formatCurrencyM(prop.price)}</p>
          </div>
          <div class="text-sm text-gray-600 dark:text-gray-400 mb-2">
            <p>📍 \${escapeHtml(prop.location)}, Ward \${prop.ward}</p>
            <div class="flex gap-2 mt-1">
              <span class="px-2 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded text-xs">\${prop.type}</span>
              <span class="px-2 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded text-xs">\${prop.status}</span>
              <span class="px-2 py-1 \${prop.listingStatus === 'Active' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : prop.listingStatus === 'Under Contract' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-gray-200 text-gray-800 dark:bg-gray-600 dark:text-gray-200'} rounded text-xs">\${prop.listingStatus}</span>
            </div>
          </div>
          <div class="text-xs text-gray-500 mb-3">
            <span>\${prop.bedrooms} bed</span> • <span>\${prop.bathrooms} bath</span> • <span>\${prop.area} sq ft</span>
          </div>
          <div class="flex gap-2">
            <button onclick="viewProperty('\${prop.id}')" class="flex-1 bg-blue-500 text-white px-3 py-1.5 rounded-md text-xs sm:text-sm hover:bg-blue-600">View</button>
            <button onclick="editProperty('\${prop.id}')" class="flex-1 bg-yellow-500 text-white px-3 py-1.5 rounded-md text-xs sm:text-sm hover:bg-yellow-600">Edit</button>
            <button onclick="deleteProperty('\${prop.id}', '\${escapeHtml(prop.title)}')" class="flex-1 bg-red-500 text-white px-3 py-1.5 rounded-md text-xs sm:text-sm hover:bg-red-600">Delete</button>
          </div>
        </div>
      \`).join('');

      propertiesList.innerHTML = html;

      // Pagination
      if (data.pagination) {
        const pagination = document.getElementById('pagination');
        let html = '';
        if (data.pagination.hasPrev) {
          html += \`<button onclick="loadProperties(\${data.pagination.page - 1})" class="px-3 sm:px-4 py-2 border dark:border-gray-600 rounded-lg text-sm">Previous</button>\`;
        }
        html += \`<span class="px-3 sm:px-4 text-sm sm:text-base">Page \${data.pagination.page} of \${data.pagination.totalPages}</span>\`;
        if (data.pagination.hasNext) {
          html += \`<button onclick="loadProperties(\${data.pagination.page + 1})" class="px-3 sm:px-4 py-2 border dark:border-gray-600 rounded-lg text-sm">Next</button>\`;
        }
        pagination.innerHTML = html;
      }
    }
  } catch (e) {
    loading.classList.add('hidden');
    showToast('Error loading properties: ' + e.message, 'error');
  }
}

function clearFilters() {
  document.getElementById('search').value = '';
  document.getElementById('min-price').value = '';
  document.getElementById('max-price').value = '';
  document.getElementById('filter-type').value = '';
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-listing-status').value = '';
  document.getElementById('filter-ward').value = '';
  loadProperties(1);
}

async function handleAddProperty(e) {
  e.preventDefault();
  try {
    const form = e.target;
    const editId = form.dataset.editId; // Check if this is an edit
    const priceInput = document.getElementById('prop-price').value;
    const price = parseFloat(priceInput) * 1000000; // Convert M MMK to MMK
    
    const data = {
      title: document.getElementById('prop-title').value,
      price: price,
      ward: parseInt(document.getElementById('prop-ward').value),
      location: document.getElementById('prop-location').value,
      type: document.getElementById('prop-type').value,
      status: document.getElementById('prop-status').value,
      listingStatus: document.getElementById('prop-listing-status').value,
      bedrooms: parseInt(document.getElementById('prop-bedrooms').value) || 0,
      bathrooms: parseInt(document.getElementById('prop-bathrooms').value) || 0,
      area: parseFloat(document.getElementById('prop-area').value) || 0,
      phone: document.getElementById('prop-phone').value,
      description: document.getElementById('prop-description').value,
      images: [],
    };

    const url = editId ? API_BASE + '/api/properties/' + editId : API_BASE + '/api/properties';
    const method = editId ? 'PUT' : 'POST';
    
    const res = await fetch(url, {
      method: method,
      headers: getHeaders(true),
      body: JSON.stringify(data)
    });
    
    const result = await res.json();
    if (result.success) {
      const message = editId ? 'Property updated successfully!' : 'Property added successfully!';
      showToast(message, 'success');
      
      // Reset form and clear edit state
      document.getElementById('property-form').reset();
      delete form.dataset.editId;
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.textContent = 'Add Property';
      }
      
      showSection('properties');
      loadProperties(1);
    } else {
      const errorMsg = result.error || (result.errors ? JSON.stringify(result.errors) : 'Failed to save property');
      showToast('Error: ' + errorMsg, 'error');
    }
  } catch (e) {
    showToast('Error saving property: ' + e.message, 'error');
  }
}

async function viewProperty(id) {
  try {
    const loading = document.getElementById('loading');
    loading.classList.remove('hidden');
    
    const res = await fetch(API_BASE + '/api/properties/' + id);
    const data = await res.json();
    loading.classList.add('hidden');
    
    if (data.success) {
      const prop = data.data;
      const content = document.getElementById('property-detail-content');
      content.innerHTML = \`
        <div class="mb-4">
          <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4">
            <div>
              <h2 class="text-2xl sm:text-3xl font-bold mb-2">\${escapeHtml(prop.title)}</h2>
              <p class="text-xl sm:text-2xl text-blue-600 font-bold mb-2">\${formatCurrencyM(prop.price)}</p>
            </div>
            <div class="flex gap-2 mt-2 sm:mt-0">
              <button onclick="editProperty('\${prop.id}')" class="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 text-sm sm:text-base">✏️ Edit</button>
              <button onclick="deleteProperty('\${prop.id}', '\${escapeHtml(prop.title)}')" class="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 text-sm sm:text-base">🗑️ Delete</button>
            </div>
          </div>
          
          <div class="bg-gray-100 dark:bg-gray-700 p-4 rounded-lg mb-4">
            <p class="text-gray-600 dark:text-gray-300 mb-2 text-base sm:text-lg">📍 \${escapeHtml(prop.location)}, Ward \${prop.ward}</p>
            <div class="flex flex-wrap gap-2 mb-3">
              <span class="px-3 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded-full text-sm">\${prop.type}</span>
              <span class="px-3 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded-full text-sm">\${prop.status}</span>
              <span class="px-3 py-1 \${prop.listingStatus === 'Active' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : prop.listingStatus === 'Under Contract' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-gray-200 text-gray-800 dark:bg-gray-600 dark:text-gray-200'} rounded-full text-sm">\${prop.listingStatus}</span>
            </div>
          </div>
          
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 my-4">
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Bedrooms</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.bedrooms}</div>
            </div>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Bathrooms</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.bathrooms}</div>
            </div>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Area</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.area} sq ft</div>
            </div>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Commission</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.commissionPercent}%</div>
            </div>
          </div>
          
          <div class="mb-4">
            <h3 class="font-bold mb-2 text-base sm:text-lg">Description</h3>
            <p class="text-sm sm:text-base bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">\${escapeHtml(prop.description || 'No description provided')}</p>
          </div>
          
          <div class="mb-4">
            <h3 class="font-bold mb-2 text-base sm:text-lg">Contact Information</h3>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">
              <p class="text-sm sm:text-base"><strong>Phone:</strong> <a href="tel:\${escapeHtml(prop.phone)}" class="text-blue-600 hover:underline">\${escapeHtml(prop.phone)}</a></p>
              \${prop.agentId ? '<p class="text-sm sm:text-base mt-2"><strong>Agent ID:</strong> ' + prop.agentId.substring(0, 8) + '...</p>' : ''}
            </div>
          </div>
          
          <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-4">
            <p>Created: \${new Date(prop.createdAt).toLocaleString()}</p>
            <p>Last Updated: \${new Date(prop.updatedAt).toLocaleString()}</p>
          </div>
        </div>
      \`;
      showSection('property-detail');
    } else {
      showToast('Property not found', 'error');
    }
  } catch (e) {
    showToast('Error loading property: ' + e.message, 'error');
  }
}

async function editProperty(id) {
  try {
    // Load property data
    const res = await fetch(API_BASE + '/api/properties/' + id, {
      headers: getHeaders()
    });
    
    if (!res.ok) {
      throw new Error('Failed to load property');
    }
    
    const result = await res.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to load property');
    }
    
    const prop = result.data;
    
    // Populate form with property data
    document.getElementById('prop-title').value = prop.title || '';
    document.getElementById('prop-price').value = prop.price ? (prop.price / 1000000).toFixed(2) : '';
    document.getElementById('prop-ward').value = prop.ward || '';
    document.getElementById('prop-location').value = prop.location || '';
    document.getElementById('prop-type').value = prop.type || '';
    document.getElementById('prop-status').value = prop.status || '';
    document.getElementById('prop-listing-status').value = prop.listingStatus || '';
    document.getElementById('prop-bedrooms').value = prop.bedrooms || '';
    document.getElementById('prop-bathrooms').value = prop.bathrooms || '';
    document.getElementById('prop-area').value = prop.area || '';
    document.getElementById('prop-phone').value = prop.phone || '';
    document.getElementById('prop-description').value = prop.description || '';
    
    // Show edit form
    showSection('add-property');
    showToast('Edit property form loaded. Make changes and submit.', 'info');
    
    // Update form handler to handle edit
    const form = document.getElementById('property-form');
    if (form) {
      form.dataset.editId = id; // Store edit ID
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.textContent = 'Update Property';
      }
    }
  } catch (e) {
    showToast('Error loading property: ' + e.message, 'error');
  }
}

async function deleteProperty(id, title) {
  if (!confirm(\`Are you sure you want to delete "\${title}"?\`)) return;
  
  try {
    const res = await fetch(API_BASE + '/api/properties/' + id, {
      method: 'DELETE',
      headers: getHeaders(true)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('Property deleted successfully!', 'success');
      loadProperties(1);
      loadStats();
    } else {
      showToast('Error: ' + (result.error || 'Failed to delete property'), 'error');
    }
  } catch (e) {
    showToast('Error deleting property: ' + e.message, 'error');
  }
}

// Agent Functions
function showAddAgentForm() {
  const modal = document.getElementById('add-agent-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    // reset form
    const form = document.getElementById('agent-form');
    if (form) form.reset();
  } else {
    alert('Add Agent form not available');
  }
}

function closeAddAgentForm() {
  const modal = document.getElementById('add-agent-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function loadAgents() {
  try {
    const res = await fetch(API_BASE + '/api/agents');
    if (!res.ok) {
      throw new Error('Failed to load agents: ' + res.status);
    }
    const data = await res.json();
    if (data.success) {
      // Implementation for loading agents
      showToast('Agents loaded successfully', 'success');
    }
  } catch (e) {
    showToast('Error loading agents: ' + e.message, 'error');
  }
}

async function handleAddAgent(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('agent-name').value.trim();
    const email = document.getElementById('agent-email').value.trim();
    const phone = document.getElementById('agent-phone').value.trim();
    const license = document.getElementById('agent-license').value.trim();
    const experience = parseInt(document.getElementById('agent-experience').value) || 0;

    const payload = {
      name: name,
      email: email,
      phone: phone,
      license: license,
      experience: experience,
      commissionPercent: 2.5 // Default commission
    };

    const res = await fetch(API_BASE + '/api/agents', {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('Agent added successfully!', 'success');
      closeAddAgentForm();
      loadAgents();
    } else {
      showToast('Error: ' + (result.error || 'Failed to add agent'), 'error');
    }
  } catch (e) {
    showToast('Error adding agent: ' + e.message, 'error');
  }
}

// User Management Functions
function showAddUserForm() {
  const modal = document.getElementById('add-user-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    // reset form
    const form = document.getElementById('user-form');
    if (form) form.reset();
  } else {
    alert('Add User form not available');
  }
}

function closeAddUserForm() {
  const modal = document.getElementById('add-user-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function loadUsers() {
  try {
    const loading = document.getElementById('loading-users');
    const usersList = document.getElementById('users-list');
    
    if (loading) loading.classList.remove('hidden');
    if (usersList) usersList.innerHTML = '';

    const res = await fetch(API_BASE + '/api/users', {
      headers: getHeaders()
    });
    
    if (!res.ok) {
      throw new Error('Failed to load users: ' + res.status);
    }
    
    const data = await res.json();
    if (loading) loading.classList.add('hidden');
    
    if (data.success) {
      const users = data.data || [];
      if (users.length === 0) {
        if (usersList) usersList.innerHTML = '<p class="text-center text-gray-500 py-8">No users found</p>';
        return;
      }

      let html = \`
        <div class="overflow-x-auto">
          <table class="w-full text-sm sm:text-base">
            <thead>
              <tr class="border-b dark:border-gray-700">
                <th class="text-left p-2">Name</th>
                <th class="text-left p-2">Email</th>
                <th class="text-left p-2">Role</th>
                <th class="text-left p-2">Created</th>
                <th class="text-left p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
      \`;

      users.forEach(user => {
        const roleColor = user.role === 'admin' ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' : 
                        user.role === 'agent' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' : 
                        'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200';
        
        html += \`
          <tr class="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
            <td class="p-2">\${escapeHtml(user.name)}</td>
            <td class="p-2">\${escapeHtml(user.email)}</td>
            <td class="p-2">
              <span class="px-2 py-1 rounded-full text-xs \${roleColor}">\${user.role}</span>
            </td>
            <td class="p-2 text-xs">\${new Date(user.createdAt).toLocaleDateString()}</td>
            <td class="p-2">
              <div class="flex gap-1">
                <button onclick="updateUserRole('\${user.id}', '\${user.role}')" class="px-2 py-1 bg-yellow-500 text-white rounded text-xs hover:bg-yellow-600">Change Role</button>
                \${user.id !== currentUser?.id ? \`<button onclick="deleteUser('\${user.id}', '\${escapeHtml(user.name)}')" class="px-2 py-1 bg-red-500 text-white rounded text-xs hover:bg-red-600">Delete</button>\` : ''}
              </div>
            </td>
          </tr>
        \`;
      });

      html += '</tbody></table></div>';
      if (usersList) usersList.innerHTML = html;
    } else {
      throw new Error(data.error || 'Failed to load users');
    }
  } catch (e) {
    console.error('Error loading users:', e);
    const usersList = document.getElementById('users-list');
    if (usersList) usersList.innerHTML = '<p class="text-center text-red-500 py-8">Error loading users: ' + e.message + '</p>';
  }
}

async function handleAddUser(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('user-name').value.trim();
    const email = document.getElementById('user-email').value.trim();
    const password = document.getElementById('user-password').value;
    const role = document.getElementById('user-role').value;

    const payload = {
      name: name,
      email: email,
      password: password,
      role: role
    };

    const res = await fetch(API_BASE + '/api/users/register', {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('User added successfully!', 'success');
      closeAddUserForm();
      loadUsers();
    } else {
      showToast('Error: ' + (result.error || 'Failed to add user'), 'error');
    }
  } catch (e) {
    showToast('Error adding user: ' + e.message, 'error');
  }
}

async function updateUserRole(userId, currentRole) {
  const newRole = prompt(\`Change role from "\${currentRole}" to:\n1. admin\n2. agent\n3. user\n\nEnter number (1-3):\`);
  
  if (!newRole) return;
  
  const roleMap = { '1': 'admin', '2': 'agent', '3': 'user' };
  const selectedRole = roleMap[newRole];
  
  if (!selectedRole || selectedRole === currentRole) {
    showToast('Invalid selection or no change made', 'error');
    return;
  }

  try {
    const res = await fetch(API_BASE + '/api/users/' + userId + '/role', {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify({ role: selectedRole })
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('User role updated successfully!', 'success');
      loadUsers();
    } else {
      showToast('Error: ' + (result.error || 'Failed to update role'), 'error');
    }
  } catch (e) {
    showToast('Error updating role: ' + e.message, 'error');
  }
}

async function deleteUser(userId, userName) {
  if (!confirm(\`Are you sure you want to delete user "\${userName}"? This action cannot be undone.\`)) return;

  try {
    const res = await fetch(API_BASE + '/api/users/' + userId, {
      method: 'DELETE',
      headers: getHeaders(true)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('User deleted successfully!', 'success');
      loadUsers();
    } else {
      showToast('Error: ' + (result.error || 'Failed to delete user'), 'error');
    }
  } catch (e) {
    showToast('Error deleting user: ' + e.message, 'error');
  }
}

// Logo Management Functions
function showLogoUploadModal() {
  const modal = document.getElementById('logo-upload-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    // Reset preview
    const preview = document.getElementById('preview-image');
    preview.classList.add('hidden');
    preview.src = '';
  }
}

function closeLogoUploadModal() {
  const modal = document.getElementById('logo-upload-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

function uploadLogo() {
  const fileInput = document.getElementById('logo-file');
  const file = fileInput.files[0];
  
  if (!file) {
    showToast('Please select a file first', 'error');
    return;
  }

  // Check file size (2MB limit)
  if (file.size > 2 * 1024 * 1024) {
    showToast('File size must be less than 2MB', 'error');
    return;
  }

  // Check file type
  if (!file.type.startsWith('image/')) {
    showToast('Please select an image file', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const logoData = e.target.result;
    
    // Save to localStorage
    localStorage.setItem('appLogo', logoData);
    
    // Update logo display
    updateLogoDisplay(logoData);
    
    // Close modal
    closeLogoUploadModal();
    
    showToast('Logo updated successfully!', 'success');
  };
  
  reader.readAsDataURL(file);
}

function resetLogo() {
  // Remove from localStorage
  localStorage.removeItem('appLogo');
  
  // Reset to default
  const defaultLogo = "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiByeD0iOCIgZmlsbD0iIzRmNDZlNSIvPgo8cGF0aCBkPSJNMjAgMTBDMTguOSAxMCAxOCAxMC45IDE4IDEyVjIwQzE4IDIxLjEgMTguOSAyMiAyMCAyMkMyMS4xIDIyIDIyIDIxLjEgMjIgMjBWMTJDMjIgMTAuOSAyMS4xIDEwIDIwIDEwWiIgZmlsbD0id2hpdGUiLz4KPHBhdGggZD0iTTEwIDIwQzguOSAyMCA4IDIwLjkgOCAyMlYzMkM4IDMzLjEgOC45IDM0IDEwIDM0SDMwQzMxLjEgMzQgMzIgMzMuMSAzMiAzMlYyMkMzMiAyMC45IDMxLjEgMjAgMzAgMjBIMTBaIiBmaWxsPSJ3aGl0ZSIvPgo8L3N2Zz4K";
  
  // Update display
  updateLogoDisplay(defaultLogo);
  
  // Close modal
  closeLogoUploadModal();
  
  showToast('Logo reset to default', 'info');
}

function updateLogoDisplay(logoData) {
  const logoImg = document.getElementById('app-logo');
  if (logoImg && logoData) {
    logoImg.src = logoData;
  }
}

function loadSavedLogo() {
  const savedLogo = localStorage.getItem('appLogo');
  if (savedLogo) {
    updateLogoDisplay(savedLogo);
  }
}

// Utility Functions
function formatCurrencyM(amount) {
  const millions = amount / 1000000;
  return new Intl.NumberFormat('en-MM', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1 
  }).format(millions) + ' M MMK';
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Activity Logs
async function loadActivityLogs() {
  try {
    const res = await fetch(API_BASE + '/api/activity-logs', {
      headers: getHeaders()
    });
    const data = await res.json();
    if (data.success) {
      // Implementation for loading activity logs
      showToast('Activity logs loaded', 'success');
    }
  } catch (e) {
    showToast('Error loading activity logs', 'error');
  }
}

// Suggestion Functions
function showSuggestionForm() {
  const modal = document.getElementById('suggestion-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
  }
}

function closeSuggestionForm() {
  const modal = document.getElementById('suggestion-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function handleSuggestion(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('suggest-name').value.trim();
    const email = document.getElementById('suggest-email').value.trim();
    const message = document.getElementById('suggest-message').value.trim();

    const payload = { name, email, message };

    const res = await fetch(API_BASE + '/api/suggestions', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (result.success) {
      showToast('Suggestion sent — thank you!', 'success');
      closeSuggestionForm();
    } else {
      showToast('Error: ' + (result.error || 'Failed to send suggestion'), 'error');
    }
  } catch (err) {
    showToast('Error sending suggestion: ' + (err.message || String(err)), 'error');
  }
}

// Excel Export
async function exportToExcel() {
  try {
    showToast('Exporting to Excel...', 'info');
    const res = await fetch(API_BASE + '/api/properties/export', {
      headers: getHeaders()
    });
    
    if (res.ok) {
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'properties-export.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast('Excel export completed!', 'success');
    } else {
      throw new Error('Export failed');
    }
  } catch (e) {
    showToast('Error exporting to Excel: ' + e.message, 'error');
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

function initialize() {
  try {
    // Set up form event listeners
    const propertyForm = document.getElementById('property-form');
    if (propertyForm) {
      propertyForm.addEventListener('submit', handleAddProperty);
    }
    
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', handleLogin);
    }

    const userForm = document.getElementById('user-form');
    if (userForm) {
      userForm.addEventListener('submit', handleAddUser);
    }

    const suggestionForm = document.getElementById('suggestion-form');
    if (suggestionForm) {
      suggestionForm.addEventListener('submit', handleSuggestion);
    }

    const agentForm = document.getElementById('agent-form');
    if (agentForm) {
      agentForm.addEventListener('submit', handleAddAgent);
    }

    // Close modal when clicking outside
    const loginModal = document.getElementById('login-modal');
    if (loginModal) {
      loginModal.addEventListener('click', (e) => {
        if (e.target === loginModal) {
          closeLoginForm();
        }
      });
    }

    const addUserModal = document.getElementById('add-user-modal');
    if (addUserModal) {
      addUserModal.addEventListener('click', (e) => {
        if (e.target === addUserModal) {
          closeAddUserForm();
        }
      });
    }

    const logoUploadModal = document.getElementById('logo-upload-modal');
    if (logoUploadModal) {
      logoUploadModal.addEventListener('click', (e) => {
        if (e.target === logoUploadModal) {
          closeLogoUploadModal();
        }
      });
    }

    const suggestionModal = document.getElementById('suggestion-modal');
    if (suggestionModal) {
      suggestionModal.addEventListener('click', (e) => {
        if (e.target === suggestionModal) {
          closeSuggestionForm();
        }
      });
    }

    const addAgentModal = document.getElementById('add-agent-modal');
    if (addAgentModal) {
      addAgentModal.addEventListener('click', (e) => {
        if (e.target === addAgentModal) {
          closeAddAgentForm();
        }
      });
    }

    // Logo file input preview
    const logoFileInput = document.getElementById('logo-file');
    if (logoFileInput) {
      logoFileInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        const preview = document.getElementById('preview-image');
        
        if (file && file.type.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = function(e) {
            preview.src = e.target.result;
            preview.classList.remove('hidden');
          };
          reader.readAsDataURL(file);
        } else {
          preview.classList.add('hidden');
          preview.src = '';
        }
      });
    }
    
    // Update auth UI
    updateAuthUI();
    
    // Load saved logo
    loadSavedLogo();
    
    // Initialize dark mode safely
    initDarkMode();
    
    // Load initial data
    loadStats();
    
    // Show dashboard by default
    showSection('dashboard');
  } catch (e) {
    console.error('Initialization error:', e);
    showToast('Error initializing application: ' + e.message, 'error');
  }

  // Make functions globally accessible for onclick handlers
  window.showSection = showSection;
  window.showAddProperty = showAddProperty;
  window.toggleDarkMode = toggleDarkMode;
  window.exportToExcel = exportToExcel;
  window.showLoginForm = showLoginForm;
  window.closeLoginForm = closeLoginForm;
  window.logout = logout;
  window.viewProperty = viewProperty;
  window.editProperty = editProperty;
  window.deleteProperty = deleteProperty;
  window.loadProperties = loadProperties;
  window.clearFilters = clearFilters;
  window.showAddAgentForm = showAddAgentForm;
  window.closeAddAgentForm = closeAddAgentForm;
  window.showAddUserForm = showAddUserForm;
  window.closeAddUserForm = closeAddUserForm;
  window.loadUsers = loadUsers;
  window.updateUserRole = updateUserRole;
  window.deleteUser = deleteUser;
  window.showLogoUploadModal = showLogoUploadModal;
  window.closeLogoUploadModal = closeLogoUploadModal;
  window.uploadLogo = uploadLogo;
  window.resetLogo = resetLogo;
  window.showSuggestionForm = showSuggestionForm;
  window.closeSuggestionForm = closeSuggestionForm;
}
`;
    
    c.header('Content-Type', 'application/javascript');
    return c.body(jsContent);
  } catch (error) {
    return c.text('// JS not found', 404, { 'Content-Type': 'application/javascript' });
  }
});

// ==================== Activity Logs ====================

// Get activity logs
app.get('/api/activity-logs', async (c) => {
  try {
    const entityType = c.req.query('entityType');
    const entityId = c.req.query('entityId');
    const limit = parseInt(c.req.query('limit') || '50');
    
    const logs = await getActivityLogs(c.env.DB, entityType, entityId, limit);
    return c.json({ success: true, data: logs });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ==================== Error Handling ====================

app.onError((err, c) => {
  console.error('Error:', err);
  return c.json(
    {
      success: false,
      error: err.message || 'Internal Server Error',
    },
    500
  );
});

app.notFound((c) => {
  return c.json({ success: false, error: 'Not Found' }, 404);
});

export default app;
