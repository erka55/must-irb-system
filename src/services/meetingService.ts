import api from './proposalService';
import { Meeting, DecisionLog, FinalDecision } from '../types/meeting';

export const meetingService = {
    getMeetings: async (): Promise<Meeting[]> => {
        const response = await api.get('/meetings/');
        return response.data;
    },

    getMeetingById: async (id: number): Promise<Meeting> => {
        const response = await api.get(`/meetings/${id}/`);
        return response.data;
    },

    createMeeting: async (meetingData: any) => {
        const response = await api.post('/meetings/', meetingData);
        return response.data;
    },

    recordDecision: async (
        meetingId: number,
        proposalId: number,
        decision: FinalDecision | string,
        meetingMinutes?: string,
        protocolFile?: File | null
    ): Promise<DecisionLog> => {
        const formData = new FormData();

        formData.append('proposal_id', proposalId.toString());
        formData.append('decision', decision);

        if (meetingMinutes) {
            formData.append('meeting_minutes', meetingMinutes);
        }

        if (protocolFile) {
            formData.append('protocol_file', protocolFile);
        }

        const response = await api.post(`/meetings/${meetingId}/record_decision/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });

        return response.data;
    },

    updateMeeting: async (id: number, data: any) => {
        const response = await api.patch(`/meetings/${id}/`, data);
        return response.data;
    },

    deleteMeeting: async (id: number) => {
        const response = await api.delete(`/meetings/${id}/`);
        return response.data;
    },

    // --- АЛБАН БИЧГИЙН ФУНКЦҮҮД ---
    getDecisionLetters: async (params?: any) => {
        const response = await api.get('/decision-letters/', { params });
        return response.data;
    },

    createDecisionLetter: async (data: { decision_log: number; draft_text: string }) => {
        const response = await api.post('/decision-letters/', data);
        return response.data;
    },

    updateDecisionLetter: async (id: number, data: { draft_text: string }) => {
        const response = await api.patch(`/decision-letters/${id}/`, data);
        return response.data;
    },

    // Дарга албан бичгийг баталгаажуулж түгжих
    finalizeDecisionLetter: async (id: number, draftText?: string) => {
        const response = await api.post(`/decision-letters/${id}/finalize/`, {
            draft_text: draftText,
        });
        return response.data;
    },

    // Гарын үсэг, тамгатай скан PDF хуулах
    uploadDecisionLetterPdf: async (id: number, file: File) => {
        const formData = new FormData();
        formData.append('scanned_pdf', file);

        const response = await api.post(`/decision-letters/${id}/upload_pdf/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    }
};