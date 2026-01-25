import { z } from 'zod';

export const propertySchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(200, 'Title must be less than 200 characters'),
  price: z.number().positive('Price must be positive'),
  ward: z.number().int().min(1, 'Ward must be between 1-100').max(100, 'Ward must be between 1-100'),
  location: z.string().min(3, 'Location must be at least 3 characters'),
  type: z.enum(['House', 'Apartment', 'Land', 'Shop'], {
    errorMap: () => ({ message: 'Type must be House, Apartment, Land, or Shop' }),
  }),
  status: z.enum(['For Sale', 'For Rent'], {
    errorMap: () => ({ message: 'Status must be For Sale or For Rent' }),
  }),
  listingStatus: z.enum(['Active', 'Under Contract', 'Closed']).optional(),
  description: z.string().optional(),
  bedrooms: z.number().int().min(0).optional(),
  bathrooms: z.number().int().min(0).optional(),
  area: z.number().positive().optional(),
  phone: z.string().regex(/^[0-9]{10,11}$/, 'Phone must be 10-11 digits'),
  commissionPercent: z.number().min(0).max(100).optional(),
  agentId: z.string().uuid().optional(),
  images: z.array(z.string().url()).optional(),
  internalRemarks: z.string().optional(),
});

export const agentSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().regex(/^[0-9]{10,11}$/, 'Phone must be 10-11 digits'),
  email: z.string().email('Invalid email format').optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
});

export const updatePropertySchema = propertySchema.partial();
export const updateAgentSchema = agentSchema.partial();

export const suggestionSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email('Invalid email format').optional(),
  message: z.string().min(5, 'Message must be at least 5 characters').max(2000),
});

export const registerSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1),
});

