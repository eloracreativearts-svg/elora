import api from '../lib/api';

/** Photo picked on the phone, ready for multipart upload. */
export type PhotoFile = { uri: string; name: string; type: string; size?: number };

export const photoUploadError = (error: any): string => {
  if (error?.response?.status === 413) return 'Image exceeds the upload limit. Choose a smaller image.';
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ECONNABORTED') return 'Upload timed out. Check your connection and retry.';
  return error?.message || 'Photo upload failed. Please retry.';
};

/** Direct installation: list, reports, Excel upload and per-board photos (same API as the web portal). */
export const directInstallationService = {
  list: async (params: Record<string, any>) => (await api.get('/direct-installations', { params })).data,
  filters: async () => (await api.get('/direct-installations/filters')).data,
  exportExcel: async (params: Record<string, any>) => (await api.get('/direct-installations/export', { params, responseType: 'blob' })).data,

  /** Blank upload template, or pre-filled with existing direct installations (prefill). */
  template: async (prefill = false, params: Record<string, any> = {}) =>
    (await api.get('/direct-installations/template', { params: { ...params, ...(prefill ? { prefill: 1 } : {}) }, responseType: 'blob' })).data,

  /** The server reads the Excel and returns its rows. */
  parse: async (file: PhotoFile) => {
    const fd = new FormData();
    fd.append('file', file as any);
    return (await api.post('/direct-installations/parse', fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
  validate: async (rows: any[]) => (await api.post('/direct-installations/validate', { rows })).data,
  /** Rows of ONE dealer code → creates or updates that store. */
  createOrUpdate: async (rows: any[], batchId: string) => (await api.post('/direct-installations', { rows, batchId })).data,
  uploadBoardPhoto: async (storeId: string, index: number, photo: PhotoFile) => {
    if (photo.size && photo.size > 4 * 1024 * 1024) {
      throw new Error('Image exceeds 4 MB. Choose a smaller image.');
    }
    const fd = new FormData();
    fd.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as any);
    return (await api.post(`/direct-installations/${storeId}/boards/${index}/photo`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },

  /** New stores straight to an installer (skips the recce). */
  directInstall: async (userId: string, items: Array<{ storeId: string; boards?: any[] }>) =>
    (await api.post('/stores/direct-install', { userId, items })).data,

  /** Recce / installation report for one or several stores (one file). */
  report: async (storeIds: string[], type: 'recce' | 'installation', format: 'ppt' | 'pdf') =>
    (await api.post(`/stores/${format}/bulk`, { storeIds, type }, { responseType: 'blob' })).data,
};
