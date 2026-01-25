export interface Agent {
  id: string;
  name: string;
  phone: string;
  email?: string;
  commissionPercent: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Property {
  id: string;
  title: string;
  price: number;
  ward: number;
  location: string;
  type: 'House' | 'Apartment' | 'Land' | 'Shop';
  status: 'For Sale' | 'For Rent';
  listingStatus: 'Active' | 'Under Contract' | 'Closed';
  description: string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  phone: string;
  commissionPercent: number;
  agentId?: string;
  images: string[];
  internalRemarks?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PropertyFilters {
  minPrice?: number;
  maxPrice?: number;
  type?: Property['type'];
  status?: Property['status'];
  listingStatus?: Property['listingStatus'];
  ward?: number;
  search?: string;
}

export interface BulkImportResult {
  success: number;
  failed: number;
  errors: Array<{
    row: number;
    message: string;
  }>;
}

