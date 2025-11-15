import { User } from 'firebase/auth';

export type InputType = 'text' | 'url';

export type Verdict = "Likely True" | "Likely False" | "Misleading" | "Uncertain / Mixed" | "No Consensus";

export interface VerificationResult {
  verdict: Verdict;
  explanation: string;
  confidence: number;
}

export interface Source {
  uri: string;
  title: string;
}

export interface GroundingChunkWeb {
  web: {
    uri: string;
    title: string;
  }
}

// Represents our custom user profile data
export interface AppUser {
  uid: string;
  email: string | null;
  photoURL: string | null;
}


// New type for Community Reports
export interface Report {
  id: string;
  inputType: InputType;
  inputValue: string; // text, url, or image context
  imageUrl?: string; // URL from Firebase Storage for image reports
  geminiResult: VerificationResult;
  sources: Source[];
  reporterId: string;
  reporterEmail: string;
  reporterPhotoURL?: string | null; // For displaying avatar in feed
  createdAt: {
    seconds: number;
    nanoseconds: number;
  }; // Firestore Timestamp
  votes: {
    [uid: string]: 'true' | 'false';
  };
}

// New type for user-generated text posts
export interface Post {
  id: string;
  content: string;
  authorId: string;
  authorEmail: string;
  authorPhotoURL?: string | null;
  createdAt: {
    seconds: number;
    nanoseconds: number;
  };
  imageUrl?: string;
  imagePath?: string; // For easier deletion from storage
  votes: {
    [uid: string]: 'true' | 'false';
  };
  commentCount?: number;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  authorEmail: string;
  authorPhotoURL?: string | null;
  content: string;
  createdAt: {
    seconds: number;
    nanoseconds: number;
  };
}

export type FeedItem = Report | Post;