// Script to add demo admin user
import { hashPassword } from './security';
import { createUser, getUserByEmail } from './db';

export async function addDemoUser(DB: D1Database) {
  try {
    // Check if admin user already exists
    const existingUser = await getUserByEmail(DB, 'admin@example.com');
    if (existingUser) {
      console.log('Demo admin user already exists');
      return { success: true, message: 'Demo admin user already exists' };
    }

    // Create demo admin user
    const hashedPassword = await hashPassword('admin123');
    const adminUser = {
      name: 'Demo Admin',
      email: 'admin@example.com',
      passwordHash: hashedPassword,
      role: 'admin' as const
    };

    const result = await createUser(DB, adminUser);
    console.log('Demo admin user created successfully');
    
    return { 
      success: true, 
      message: 'Demo admin user created successfully',
      user: { email: 'admin@example.com', role: 'admin' }
    };
  } catch (error: any) {
    console.error('Error creating demo user:', error);
    return { success: false, error: error.message };
  }
}
