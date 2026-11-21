import api from '../lib/api';

export const storeService = {
  getAssignedPersonnel: async (stage: 'RECCE' | 'INSTALLATION') => {
    const { data } = await api.get('/stores/personnel', { params: { stage } });
    return data;
  },

  getAll: async (params?: any) => {
    const { data } = await api.get('/stores', { params });
    return data;
  },

  getById: async (id: string) => {
    try {
      const response = await api.get(`/stores/${id}`);
      
      // Handle different response structures
      if (response.data.store) {
        return response.data; // Return full response if it has store property
      } else if (response.data._id) {
        return { store: response.data }; // Wrap single store object
      } else {
        return { store: response.data };
      }
    } catch (error: any) {
      throw error;
    }
  },

  create: async (storeData: any) => {
    const isFormData = typeof FormData !== 'undefined' && storeData instanceof FormData;
    const { data } = await api.post('/stores', storeData, isFormData ? {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    } : undefined);
    return data;
  },

  update: async (id: string, storeData: any) => {
    const { data } = await api.put(`/stores/${id}`, storeData);
    return data;
  },

  delete: async (id: string) => {
    const { data } = await api.delete(`/stores/${id}`);
    return data;
  },

  bulkUpdate: async (storeIds: string[], updateData: any) => {
    const { data } = await api.put('/stores/bulk', { storeIds, updateData });
    return data;
  },

  bulkDelete: async (storeIds: string[]) => {
    const { data } = await api.delete('/stores/bulk', { data: { storeIds } });
    return data;
  },

  export: async (params?: any) => {
    const response = await api.get('/stores/export', { 
      params,
      responseType: 'blob'
    });
    return response.data;
  },

  uploadBulk: async (file: any) => {
    const formData = new FormData();
    formData.append('file', file);
    
    const { data } = await api.post('/stores/bulk-upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data;
  },

  assignRecce: async (storeId: string, userId: string) => {
    const { data } = await api.post(`/stores/${storeId}/assign-recce`, { userId });
    return data;
  },

  assignInstallation: async (storeId: string, userId: string) => {
    const { data } = await api.post(`/stores/${storeId}/assign-installation`, { userId });
    return data;
  },

  reviewReccePhoto: async (storeId: string, photoIndex: number, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    const { data } = await api.put(`/stores/${storeId}/recce-photos/${photoIndex}/review`, { status, reason });
    return data;
  },

  // Recce Operations
  submitRecce: async (storeId: string, formData: FormData) => {
    const { data } = await api.post(`/stores/${storeId}/recce`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 120000,
    });
    return data;
  },

  updateReccePhotoStatus: async (storeId: string, photoIndex: number, statusData: any) => {
    const { data } = await api.post(`/stores/${storeId}/recce/photos/${photoIndex}/review`, statusData);
    return data;
  },

  getElements: async () => {
    const { data } = await api.get('/elements');
    return data;
  },

  // Installation Operations
  submitInstallation: async (storeId: string, formData: FormData) => {
    const { data } = await api.post(`/stores/${storeId}/installation`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 120000,
    });
    return data;
  },

  // Bulk Operations
  bulkPpt: async (storeIds: string[], type: string = 'recce') => {
    const response = await api.post('/stores/ppt/bulk', {
      storeIds,
      type
    }, { responseType: 'blob' });
    return response.data;
  },

  bulkPdf: async (storeIds: string[], type: string = 'recce') => {
    const response = await api.post('/stores/pdf/bulk', {
      storeIds,
      type
    }, { responseType: 'blob' });
    return response.data;
  },

  exportRecce: async () => {
    const response = await api.get('/stores/export/recce', { responseType: 'blob' });
    return response.data;
  },

  exportInstallation: async (params?: { installationAssignedTo?: string }) => {
    const response = await api.get('/stores/export/installation', { responseType: 'blob', params });
    return response.data;
  },

  // Client Operations
  getClients: async (params?: any) => {
    const { data } = await api.get('/clients', { params });
    return data;
  },

  // Distinct list of cities across all stores — used to populate the City filter
  // (same endpoint elora-web uses on Stores/RFQ/Recce/Reports).
  getCities: async () => {
    const { data } = await api.get('/stores/cities');
    return data;
  },

  // Assignment Operations
  assign: async (storeIds: string[], userId: string, stage: 'RECCE' | 'INSTALLATION') => {
    const { data } = await api.post('/stores/assign', {
      storeIds,
      userId,
      stage
    });
    return data;
  },

  approveAllReccePhotos: async (storeId: string) => {
    const { data } = await api.post(`/stores/${storeId}/recce/approve-all`);
    return data;
  },

  // Approval Operations
  approveRecce: async (storeId: string) => {
    const { data } = await api.post(`/stores/${storeId}/recce/review`, { status: 'APPROVED' });
    return data;
  },

  rejectRecce: async (storeId: string) => {
    const { data } = await api.post(`/stores/${storeId}/recce/review`, { status: 'REJECTED' });
    return data;
  },

  // Template and Upload
  getTemplate: async () => {
    const response = await api.get('/stores/template', { responseType: 'blob' });
    return response.data;
  },

  upload: async (formData: FormData) => {
    const { data } = await api.post('/stores/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data;
  },

  // Download Operations
  getPdf: async (storeId: string, type: 'recce' | 'installation') => {
    const response = await api.get(`/stores/${storeId}/pdf/${type}`, { responseType: 'blob' });
    return response.data;
  },

  getPpt: async (storeId: string, type: 'recce' | 'installation') => {
    const response = await api.get(`/stores/${storeId}/ppt/${type}`, { responseType: 'blob' });
    return response.data;
  },

  getExcel: async (storeId: string, type: 'recce' | 'installation') => {
    const response = await api.get(`/stores/${storeId}/excel/${type}`, { responseType: 'blob' });
    return response.data;
  },

  // Unassign Operations
  // Move a job to another person (only before work is submitted)
  transfer: async (storeIds: string[], userId: string, stage: 'RECCE' | 'INSTALLATION', reason?: string) => {
    const { data } = await api.post('/stores/transfer', { storeIds, userId, stage, reason });
    return data;
  },
  // A person's unfinished jobs, and moving all of them at once
  getPendingWork: async (userId: string) => {
    const { data } = await api.get(`/stores/pending-work/${userId}`);
    return data;
  },
  transferUserWork: async (payload: { fromUserId: string; recceToUserId?: string; installationToUserId?: string; reason?: string }) => {
    const { data } = await api.post('/stores/transfer-user-work', payload);
    return data;
  },

  unassign: async (storeIds: string[], stage: 'RECCE' | 'INSTALLATION') => {
    const { data } = await api.post('/stores/unassign', {
      storeIds,
      stage
    });
    return data;
  },

  // Store Details
  getStoreDetails: async (storeId: string) => {
    const { data } = await api.get(`/stores/${storeId}`);
    return data;
  },

  // Client Elements with better error handling
  getClientElements: async (clientId: string) => {
    try {
      const response = await api.get(`/clients/${clientId}`);
      
      // Handle different response structures
      let clientData = response.data;
      if (response.data.client) {
        clientData = response.data.client;
      }
      
      // Ensure elements array exists
      if (!clientData.elements) {
        clientData.elements = [];
      }
      
      // Map element data to ensure consistent structure
      clientData.elements = clientData.elements.map((element: any) => ({
        _id: element._id || element.elementId,
        elementId: element.elementId || element._id,
        elementName: element.elementName || element.name,
        name: element.name || element.elementName,
        customRate: element.customRate || element.rate || element.standardRate || 0,
        standardRate: element.standardRate || element.customRate || element.rate || 0,
        baseRate: element.baseRate || element.customRate || element.standardRate || 0
      }));
      
      return { client: clientData };
    } catch (error: any) {
      throw error;
    }
  },

  // File Download Helper
  downloadFile: async (url: string, filename: string) => {
    const response = await api.get(url, { responseType: 'blob' });
    return { blob: response.data, filename };
  },

  // Bulk Export Operations
  exportStores: async (params?: any) => {
    const response = await api.get('/stores/export', { 
      params,
      responseType: 'blob'
    });
    return response.data;
  },

  // Store Statistics
  getStats: async () => {
    const { data } = await api.get('/stores/stats');
    return data;
  },
};
