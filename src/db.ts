import { Property, Agent, PropertyFilters } from './types';

export interface Env {
  DB: D1Database;
}

// Helper function to parse JSON array from text
function parseImages(imagesText: string | null): string[] {
  if (!imagesText) return [];
  try {
    return JSON.parse(imagesText);
  } catch {
    return [];
  }
}

// Helper function to stringify images array
function stringifyImages(images: string[]): string {
  return JSON.stringify(images);
}

// Convert database row to Property object
export function rowToProperty(row: any): Property {
  return {
    id: row.id,
    title: row.title,
    price: row.price,
    ward: row.ward,
    location: row.location,
    type: row.type as Property['type'],
    status: row.status as Property['status'],
    listingStatus: row.listing_status as Property['listingStatus'],
    description: row.description || '',
    bedrooms: row.bedrooms || 0,
    bathrooms: row.bathrooms || 0,
    area: row.area || 0,
    phone: row.phone,
    commissionPercent: row.commission_percent || 0,
    agentId: row.agent_id || undefined,
    images: parseImages(row.images),
    internalRemarks: row.internal_remarks || undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

// Convert database row to Agent object
export function rowToAgent(row: any): Agent {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email || undefined,
    commissionPercent: row.commission_percent || 0,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

// Property CRUD operations
export async function getProperties(db: D1Database, filters?: PropertyFilters): Promise<Property[]> {
  let query = 'SELECT * FROM properties WHERE 1=1';
  const params: any[] = [];

  if (filters) {
    if (filters.minPrice !== undefined) {
      query += ' AND price >= ?';
      params.push(filters.minPrice);
    }
    if (filters.maxPrice !== undefined) {
      query += ' AND price <= ?';
      params.push(filters.maxPrice);
    }
    if (filters.type) {
      query += ' AND type = ?';
      params.push(filters.type);
    }
    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters.listingStatus) {
      query += ' AND listing_status = ?';
      params.push(filters.listingStatus);
    }
    if (filters.ward) {
      query += ' AND ward = ?';
      params.push(filters.ward);
    }
    if (filters.search) {
      query += ' AND (title LIKE ? OR location LIKE ? OR description LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }
  }

  query += ' ORDER BY created_at DESC';

  const result = await db.prepare(query).bind(...params).all();
  return (result.results || []).map(rowToProperty);
}

export async function getPropertyById(db: D1Database, id: string): Promise<Property | null> {
  const result = await db.prepare('SELECT * FROM properties WHERE id = ?').bind(id).first();
  return result ? rowToProperty(result) : null;
}

export async function createProperty(db: D1Database, property: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Promise<Property> {
  const id = crypto.randomUUID();
  const now = Date.now();

  await db.prepare(`
    INSERT INTO properties (
      id, title, price, ward, location, type, status, listing_status,
      description, bedrooms, bathrooms, area, phone, commission_percent,
      agent_id, images, internal_remarks, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    property.title,
    property.price,
    property.ward,
    property.location,
    property.type,
    property.status,
    property.listingStatus,
    property.description,
    property.bedrooms,
    property.bathrooms,
    property.area,
    property.phone,
    property.commissionPercent,
    property.agentId || null,
    stringifyImages(property.images),
    property.internalRemarks || null,
    now,
    now
  ).run();

  return getPropertyById(db, id) as Promise<Property>;
}

export async function updateProperty(
  db: D1Database,
  id: string,
  updates: Partial<Omit<Property, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<Property | null> {
  const updateEntries = Object.entries(updates);
  if (updateEntries.length === 0) {
    return getPropertyById(db, id);
  }

  const now = Date.now();
  const fields: string[] = [];
  const values: any[] = [];

  const columnMapping: { [key in keyof typeof updates]?: string } = {
    listingStatus: 'listing_status',
    commissionPercent: 'commission_percent',
    agentId: 'agent_id',
    internalRemarks: 'internal_remarks',
  };

  for (const [key, value] of updateEntries) {
    const columnName = columnMapping[key as keyof typeof updates] || key;
    fields.push(`${columnName} = ?`);
    if (key === 'images' && Array.isArray(value)) {
      values.push(stringifyImages(value));
    } else {
      values.push(value ?? null);
    }
  }

  fields.push('updated_at = ?');
  values.push(now);
  values.push(id);

  await db.prepare(`UPDATE properties SET ${fields.join(', ')} WHERE id = ?`).bind(...values).run();
  return getPropertyById(db, id);
}

export async function deleteProperty(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM properties WHERE id = ?').bind(id).run();
  return result.success;
}

// Agent CRUD operations
export async function getAgents(db: D1Database): Promise<Agent[]> {
  const result = await db.prepare('SELECT * FROM agents ORDER BY created_at DESC').all();
  return (result.results || []).map(rowToAgent);
}

export async function getAgentById(db: D1Database, id: string): Promise<Agent | null> {
  const result = await db.prepare('SELECT * FROM agents WHERE id = ?').bind(id).first();
  return result ? rowToAgent(result) : null;
}

export async function createAgent(db: D1Database, agent: Omit<Agent, 'id' | 'createdAt' | 'updatedAt'>): Promise<Agent> {
  const id = crypto.randomUUID();
  const now = Date.now();

  await db.prepare(`
    INSERT INTO agents (id, name, phone, email, commission_percent, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    agent.name,
    agent.phone,
    agent.email || null,
    agent.commissionPercent,
    now,
    now
  ).run();

  return getAgentById(db, id) as Promise<Agent>;
}

export async function updateAgent(
  db: D1Database,
  id: string,
  updates: Partial<Omit<Agent, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<Agent | null> {
  const updateEntries = Object.entries(updates);
  if (updateEntries.length === 0) {
    return getAgentById(db, id);
  }

  const now = Date.now();
  const fields: string[] = [];
  const values: any[] = [];

  const columnMapping: { [key in keyof typeof updates]?: string } = {
    commissionPercent: 'commission_percent',
  };

  for (const [key, value] of updateEntries) {
    const columnName = columnMapping[key as keyof typeof updates] || key;
    fields.push(`${columnName} = ?`);
    values.push(value ?? null);
  }

  fields.push('updated_at = ?');
  values.push(now);
  values.push(id);

  await db.prepare(`UPDATE agents SET ${fields.join(', ')} WHERE id = ?`).bind(...values).run();
  return getAgentById(db, id);
}

export async function deleteAgent(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM agents WHERE id = ?').bind(id).run();
  return result.success;
}

// Pagination support
export interface PaginationResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export async function getPropertiesPaginated(
  db: D1Database,
  filters?: PropertyFilters,
  page: number = 1,
  limit: number = 20
): Promise<PaginationResult<Property>> {
  let offset = (page - 1) * limit;
  
  // Build base query
  let baseQuery = 'FROM properties WHERE 1=1';
  const params: any[] = [];

  if (filters) {
    if (filters.minPrice !== undefined) {
      baseQuery += ' AND price >= ?';
      params.push(filters.minPrice);
    }
    if (filters.maxPrice !== undefined) {
      baseQuery += ' AND price <= ?';
      params.push(filters.maxPrice);
    }
    if (filters.type) {
      baseQuery += ' AND type = ?';
      params.push(filters.type);
    }
    if (filters.status) {
      baseQuery += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters.listingStatus) {
      baseQuery += ' AND listing_status = ?';
      params.push(filters.listingStatus);
    }
    if (filters.ward) {
      baseQuery += ' AND ward = ?';
      params.push(filters.ward);
    }
    if (filters.search) {
      baseQuery += ' AND (title LIKE ? OR location LIKE ? OR description LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }
  }

  // Get total count
  const countQuery = `SELECT COUNT(*) as total ${baseQuery}`;
  const countResult = await db.prepare(countQuery).bind(...params).first();
  const total = (countResult as any)?.total || 0;

  const totalPages = Math.ceil(total / limit) || 1;

  // If requested page is out of bounds, fetch the last valid page instead
  if (page > totalPages) {
    page = totalPages;
    offset = (page - 1) * limit;
  }
  // Get paginated data
  const dataQuery = `SELECT * ${baseQuery} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
  const dataParams = [...params, limit, offset];
  const result = await db.prepare(dataQuery).bind(...dataParams).all();
  const properties = (result.results || []).map(rowToProperty);

  return {
    data: properties,
    pagination: {
      page,
      limit,
      total,
      totalPages: totalPages,
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
}

// Activity logging
export interface ActivityLog {
  id: string;
  userId?: string;
  action: string;
  entityType: string;
  entityId: string;
  changes?: any;
  ipAddress?: string;
  createdAt: Date;
}

export async function logActivity(
  db: D1Database,
  userId: string | undefined,
  action: string,
  entityType: string,
  entityId: string,
  changes?: any,
  ipAddress?: string
): Promise<void> {
  const id = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO activity_logs (id, user_id, action, entity_type, entity_id, changes, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    userId || null,
    action,
    entityType,
    entityId,
    changes ? JSON.stringify(changes) : null,
    ipAddress || null,
    Date.now()
  ).run();
}

export async function getActivityLogs(
  db: D1Database,
  entityType?: string,
  entityId?: string,
  limit: number = 50
): Promise<ActivityLog[]> {
  let query = 'SELECT * FROM activity_logs WHERE 1=1';
  const params: any[] = [];

  if (entityType) {
    query += ' AND entity_type = ?';
    params.push(entityType);
  }
  if (entityId) {
    query += ' AND entity_id = ?';
    params.push(entityId);
  }

  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);

  const result = await db.prepare(query).bind(...params).all();
  return (result.results || []).map((row: any) => ({
    id: row.id,
    userId: row.user_id || undefined,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    changes: row.changes ? JSON.parse(row.changes) : undefined,
    ipAddress: row.ip_address || undefined,
    createdAt: new Date(row.created_at),
  }));
}

// =============== Users ==================
export interface User {
  id: string;
  name?: string;
  email: string;
  passwordHash: string;
  role: string;
  createdAt: Date;
  updatedAt: Date;
}

export function rowToUser(row: any): User {
  return {
    id: row.id,
    name: row.name || undefined,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role || 'user',
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export async function getUserByEmail(db: D1Database, email: string): Promise<User | null> {
  const res = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  return res ? rowToUser(res) : null;
}

export async function getUserById(db: D1Database, id: string): Promise<User | null> {
  const res = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  return res ? rowToUser(res) : null;
}

export async function createUser(db: D1Database, user: { name?: string; email: string; passwordHash: string; role?: string }): Promise<User> {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(id, user.name || null, user.email, user.passwordHash, user.role || 'user', now, now).run();
  return getUserById(db, id) as Promise<User>;
}

export async function getUsers(db: D1Database): Promise<User[]> {
  const result = await db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
  return (result.results || []).map(rowToUser);
}

export async function updateUserRole(db: D1Database, id: string, role: string): Promise<User | null> {
  const now = Date.now();
  await db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').bind(role, now, id).run();
  return getUserById(db, id);
}

// ==================== Statistics ====================

export interface DashboardStats {
  totalProperties: number;
  activeProperties: number;
  underContract: number;
  closed: number;
  forSale: number;
  forRent: number;
  totalAgents: number;
  totalValue: number;
}

export async function getStats(db: D1Database): Promise<DashboardStats> {
  const statsQueries = [
    db.prepare("SELECT COUNT(*) as total FROM properties"),
    db.prepare("SELECT COUNT(*) as total FROM properties WHERE listing_status = 'Active'"),
    db.prepare("SELECT COUNT(*) as total FROM properties WHERE listing_status = 'Under Contract'"),
    db.prepare("SELECT COUNT(*) as total FROM properties WHERE listing_status = 'Closed'"),
    db.prepare("SELECT COUNT(*) as total FROM properties WHERE status = 'For Sale'"),
    db.prepare("SELECT COUNT(*) as total FROM properties WHERE status = 'For Rent'"),
    db.prepare("SELECT COUNT(*) as total FROM agents"),
    db.prepare("SELECT SUM(price) as total FROM properties"),
  ];

  const results = await db.batch(statsQueries);
  const resultsAny = results as any[];

  return {
    totalProperties: Number(resultsAny[0]?.results?.[0]?.total || 0),
    activeProperties: Number(resultsAny[1]?.results?.[0]?.total || 0),
    underContract: Number(resultsAny[2]?.results?.[0]?.total || 0),
    closed: Number(resultsAny[3]?.results?.[0]?.total || 0),
    forSale: Number(resultsAny[4]?.results?.[0]?.total || 0),
    forRent: Number(resultsAny[5]?.results?.[0]?.total || 0),
    totalAgents: Number(resultsAny[6]?.results?.[0]?.total || 0),
    totalValue: Number(resultsAny[7]?.results?.[0]?.total || 0),
  };
}
