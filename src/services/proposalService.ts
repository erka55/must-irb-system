import axios from 'axios';
import { Proposal, CreateProposalData, PostApprovalReport } from '../types/proposal';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = sessionStorage.getItem('access_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 1. Бүх хүсэлтийг татах (Архивын төлөвөөр шүүх боломжтой)
export const getProposals = async (isArchived?: boolean): Promise<Proposal[]> => {
  const params = isArchived !== undefined ? { is_archived: isArchived } : {};
  const res = await api.get('/proposals/', { params });
  return res.data;
};

// 2. ID-гаар тухайн хүсэлтийг татах
export const getProposalById = async (id: string | number): Promise<Proposal> => {
  const res = await api.get(`/proposals/${id}/`);
  return res.data;
};

// 3. Шинэ хүсэлт үүсгэх
export const createProposal = async (data: CreateProposalData): Promise<Proposal> => {
  const res = await api.post('/proposals/', data);
  return res.data;
};

// 4. Файл хуулах
export const uploadProposalDocument = async (
  proposalId: number | string,
  file: File,
  docType: string = 'PROTOCOL'
) => {
  const formData = new FormData();
  formData.append('proposal', proposalId.toString());
  formData.append('file', file);
  formData.append('document_type', docType);

  const res = await api.post('/documents/', formData, {
    transformRequest: (data, headers) => {
      delete headers['Content-Type'];
      return data;
    },
  });

  return res.data;
};

// 5. Шүүмжлэгчдийн жагсаалт авах
export const getReviewers = async () => {
  const res = await api.get('/proposals/reviewers/');
  return res.data;
};

// 6. Шүүмжлэгч томилох
export const assignReviewer = async (proposalId: number | string, reviewerId: number | string) => {
  const res = await api.post(`/proposals/${proposalId}/assign-reviewer/`, {
    reviewer_id: reviewerId,
  });
  return res.data;
};

// 7. Тухайн төслийн баримт бичгүүдийг татах
export const getProposalDocuments = async (proposalId: string | number) => {
  const res = await api.get(`/documents/?proposal=${proposalId}`);
  return res.data;
};

// 8. Баримт бичиг устгах
export const deleteProposalDocument = async (docId: number) => {
  const res = await api.delete(`/documents/${docId}/`);
  return res.data;
};

// 9. Ноорог төслийг албан ёсоор илгээх
export const submitProposal = async (proposalId: number | string) => {
  const res = await api.post(`/proposals/${proposalId}/submit/`);
  return res.data;
};

// 10. Ноорог төслийг устгах
export const deleteProposal = async (id: string | number): Promise<void> => {
  await api.delete(`/proposals/${id}/`);
};

// 11. Төслийн мэдээлэл шинэчлэх (inline edit)
export const updateProposal = async (
  id: string | number,
  data: { title?: string; summary?: string }
): Promise<Proposal> => {
  const res = await api.patch(`/proposals/${id}/`, data);
  return res.data;
};

// 12. Шүүмжлэгчийн дүгнэлт оруулах
export const submitReview = async (data: {
  proposal: number | string;
  comments: string;
  decision: string;
}) => {
  const res = await api.post('/reviews/', data);
  return res.data;
};

// 13. Төслийг архивт шилжүүлэх (Дарга, Нарийн бичиг)
export const archiveProposal = async (
  proposalId: number | string,
  archiveNotes: string = ''
): Promise<Proposal> => {
  const res = await api.post(`/proposals/${proposalId}/archive/`, {
    archive_notes: archiveNotes,
  });
  return res.data;
};

// 14. Төслийг архиваас сэргээх (Зөвхөн Дарга)
export const unarchiveProposal = async (
  proposalId: number | string
): Promise<Proposal> => {
  const res = await api.post(`/proposals/${proposalId}/unarchive/`);
  return res.data;
};

// 15. Архивын дугаар болон байршил/тэмдэглэл засах
export const updateArchiveMetadata = async (
  proposalId: number | string,
  data: { archive_number?: string; archive_notes?: string }
): Promise<Proposal> => {
  const res = await api.patch(`/proposals/${proposalId}/update-archive/`, data);
  return res.data;
};

// 16. Төслийн архивын бүх баримтыг ZIP файлаар татаж авах
export const downloadProposalArchiveZip = async (
  proposalId: number | string,
  fileNameHint?: string
): Promise<void> => {
  try {
    const res = await api.get(`/proposals/${proposalId}/export-zip/`, {
      responseType: 'blob',
    });

    const blob = new Blob([res.data], { type: 'application/zip' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${fileNameHint || `IRB_Archive_${proposalId}`}.zip`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err: any) {
    if (err.response?.data instanceof Blob) {
      const text = await err.response.data.text();
      console.error('ZIP export server error:', err.response.status, text);
    }
    throw err;
  }
};

// 17. Зөвшөөрлийн дараах тайлан / хүсэлт илгээх (Судлаач)
export const submitPostApprovalReport = async (
  proposalId: number | string,
  formData: FormData
): Promise<PostApprovalReport> => {
  const res = await api.post(
    `/proposals/${proposalId}/post-approval-reports/`,
    formData,
    {
      transformRequest: (data, headers) => {
        delete headers['Content-Type'];
        return data;
      },
    }
  );
  return res.data;
};

// 18. Зөвшөөрлийн дараах тайланг хянах / шийдвэрлэх (Дарга, Нарийн бичиг)
export const reviewPostApprovalReport = async (
  reportId: number | string,
  data: {
    status: 'ACKNOWLEDGED' | 'REVISION_REQUIRED';
    reviewer_comment?: string;
  }
): Promise<PostApprovalReport> => {
  const res = await api.post(
    `/proposals/post-approval-reports/${reportId}/review/`,
    data
  );
  return res.data;
};

export default api;