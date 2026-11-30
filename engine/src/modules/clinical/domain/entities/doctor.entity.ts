export interface Doctor {
    id: string;
    userId: string;
    firstName: string;
    lastName: string;
    specialtyId: string;
    specialty: string;
    languages: string[];
    bio: string;
    consultationFee: number;
    rating: number;
    reviewCount: number;
    isVerified: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface DoctorCursor {
    rating: number;
    id: string;
}

export interface DoctorSearchFilters {
    query?: string;
    specialty?: string;
    language?: string;
    maxFee?: number;
    limit: number;
    cursor?: DoctorCursor;
}

export interface DoctorSearchResult {
    doctors: Doctor[];
    nextCursor: string | null;
    hasMore: boolean;
}