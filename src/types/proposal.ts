export interface Document {
  id?: number | string;
  proposal?: number | string;
  document_type?: string;
  document_type_display?: string;
  file?: string;
  uploaded_at?: string;
}

export interface Reviewer {
  id: number | string;
  username: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

export interface Proposal {
  id: number | string;
  application_no?: string;
  title: string;
  summary?: string;
  status: string;
  status_display?: string;
  researcher?: number;
  researcher_name?: string;
  reviewers?: Reviewer[];
  created_at?: string;
  updated_at?: string;
  documents?: Document[];
  reviews?: any[];
  final_decisions?: any[];
  review_progress?: {
    total_reviewers: number;
    completed_count: number;
    is_ready: boolean;
    details: {
      reviewer_name: string;
      has_submitted: boolean;
    }[];
  };
  // Архивын талбарууд
  is_archived?: boolean;
  archive_number?: string | null;
  archived_at?: string | null;
  archived_by?: number | null;
  archived_by_name?: string | null;
  retention_until?: string | null;
  archive_notes?: string | null;
}

export interface CreateProposalData {
  title: string;
  summary: string;
  methodology?: string;
}